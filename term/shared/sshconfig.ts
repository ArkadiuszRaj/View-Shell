// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// ~/.ssh/config as OpenSSH reads it: the Host blocks whose patterns match the name given, the
// first value of each keyword winning (IdentityFile adding up). Match blocks are skipped;
// Include is followed through the reader given.

export interface SshHostConfig {
  /** the name given (an alias of the config, or a host name) */
  alias: string;
  hostName: string;
  user?: string;
  port: number;
  identityFiles: string[];
  identitiesOnly: boolean;
  proxyJump?: string;
  proxyCommand?: string;
  forwardAgent: boolean;
  forwardX11: boolean;
  hostKeyAlias?: string;
  userKnownHostsFiles: string[];
  connectTimeout?: number;
  serverAliveInterval?: number;
}

interface Line {
  key: string;
  args: string[];
}

interface Block {
  /** null: before any Host (applies to all), "match": a Match block (skipped) */
  patterns: string[] | null | "match";
  lines: Line[];
}

/** the words of a line: spaces separate, "quoted" ones keep them */
export function splitArgs(s: string): string[] {
  const out: string[] = [];
  const re = /"([^"]*)"|(\S+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) out.push(m[1] ?? m[2]);
  return out;
}

export function parseSshConfig(text: string, readInclude?: (pattern: string) => string[], depth = 0): Block[] {
  const blocks: Block[] = [{ patterns: null, lines: [] }];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const m = /^(\S+?)(?:\s*=\s*|\s+)(.*)$/.exec(line);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const args = splitArgs(m[2]);
    if (key === "host") blocks.push({ patterns: args, lines: [] });
    else if (key === "match") blocks.push({ patterns: "match", lines: [] });
    else if (key === "include" && readInclude && depth < 8) {
      // the included lines belong to the block they are in
      const cur = blocks[blocks.length - 1];
      let pushed = false;
      for (const pat of args)
        for (const t of readInclude(pat))
          for (const b of parseSshConfig(t, readInclude, depth + 1)) {
            if (b.patterns === null) (pushed ? blocks[blocks.length - 1] : cur).lines.push(...b.lines);
            else {
              blocks.push(b);
              pushed = true;
            }
          }
      // the lines after the Include are of the block it was in again
      if (pushed) blocks.push({ patterns: cur.patterns, lines: [] });
    } else blocks[blocks.length - 1].lines.push({ key, args });
  }
  return blocks;
}

function globToRe(p: string): RegExp {
  return new RegExp("^" + p.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$", "i");
}

/** a Host line matches: one pattern does, no negated (!) one does */
export function hostMatches(patterns: string[], name: string): boolean {
  let hit = false;
  for (const p of patterns) {
    if (p.startsWith("!")) {
      if (globToRe(p.slice(1)).test(name)) return false;
    } else if (globToRe(p).test(name)) hit = true;
  }
  return hit;
}

const yes = (v: string | undefined) => !!v && /^(yes|true)$/i.test(v);

/**
 * The settings of a name. A name like user@host:port (or user@host) sets the user and
 * the port before the config is read (as `ssh -p port user@host`).
 */
export function resolveHost(blocks: Block[], given: string, home = "~", localUser = ""): SshHostConfig {
  let name = given;
  let user: string | undefined;
  let port: number | undefined;
  const at = name.lastIndexOf("@");
  if (at > 0) {
    user = name.slice(0, at);
    name = name.slice(at + 1);
  }
  const pm = /^(.*):(\d+)$/.exec(name);
  if (pm && !pm[1].includes(":")) {
    name = pm[1];
    port = Number(pm[2]);
  }
  // as OpenSSH: a name and a user go into ProxyCommand (%h, %r), which a shell runs, so no
  // character of a shell in them (audit-11-16 F5), and no "-" first: the command's program
  // (ssh -W %h:%p, nc %h %p) would read the name as an option of its own
  if (!/^[A-Za-z0-9._\-:[\]]+$/.test(name) || name.startsWith("-")) throw new Error(`${given}: the host name has characters a host name cannot have`);
  if (user !== undefined && (!/^[A-Za-z0-9._\-]+$/.test(user) || user.startsWith("-"))) throw new Error(`${given}: the user name has characters a user name cannot have`);
  const first = new Map<string, string[]>();
  const identity: string[] = [];
  const knownFiles: string[] = [];
  for (const b of blocks) {
    if (b.patterns === "match") continue;
    if (b.patterns !== null && !hostMatches(b.patterns, name)) continue;
    for (const l of b.lines) {
      if (l.key === "identityfile") identity.push(...l.args);
      else if (l.key === "userknownhostsfile") knownFiles.push(...l.args);
      else if (!first.has(l.key)) first.set(l.key, l.args);
    }
  }
  const get = (k: string) => first.get(k)?.join(" ");
  const hostName = (get("hostname") ?? name).replace(/%h/g, name);
  const u = user ?? get("user") ?? localUser;
  const p = port ?? (Number(get("port")) || 22);
  const expand = (s: string) =>
    s
      .replace(/^~(?=\/|$)/, home)
      .replace(/%d/g, home)
      .replace(/%h/g, hostName)
      .replace(/%r/g, u)
      .replace(/%u/g, localUser)
      .replace(/%p/g, String(p))
      .replace(/%%/g, "%");
  const jump = get("proxyjump");
  const cmd = get("proxycommand");
  return {
    alias: given,
    hostName,
    user: u || undefined,
    port: p,
    identityFiles: identity.map(expand),
    identitiesOnly: yes(get("identitiesonly")),
    proxyJump: jump && jump.toLowerCase() !== "none" ? jump : undefined,
    proxyCommand: cmd && cmd.toLowerCase() !== "none" ? expand(cmd) : undefined,
    forwardAgent: yes(get("forwardagent")),
    forwardX11: yes(get("forwardx11")) || yes(get("forwardx11trusted")),
    hostKeyAlias: get("hostkeyalias"),
    userKnownHostsFiles: (knownFiles.length ? knownFiles : ["~/.ssh/known_hosts", "~/.ssh/known_hosts2"]).map(expand),
    connectTimeout: Number(get("connecttimeout")) || undefined,
    serverAliveInterval: Number(get("serveraliveinterval")) || undefined,
  };
}

/** the names of the Host lines without wildcards: the hosts to offer */
export function configuredHosts(blocks: Block[]): string[] {
  const out: string[] = [];
  for (const b of blocks)
    if (Array.isArray(b.patterns))
      for (const p of b.patterns) if (!/[*?!]/.test(p) && !out.includes(p)) out.push(p);
  return out;
}

// --- the hosts SELforge writes into ~/.ssh/config (as VS Code's "Add New SSH Host"): a block
// of its own, marked by a comment line before its Host line; only these are changed or
// removed, the rest of the file stays as it is, byte for byte.

export const SELFORGE_MARK = "# SELforge: a host of the editor (its dialog changes this block)";

/** a host as the dialog gives it */
export interface HostEntry {
  alias: string;
  hostName: string;
  user?: string;
  port?: number;
  identityFile?: string;
  proxyJump?: string;
  forwardX11?: boolean;
}

/** what is wrong with an entry (null: nothing) */
export function checkHostEntry(e: HostEntry): string | null {
  // no "-" first in any: ssh, and the program of a ProxyCommand, would read it as an option
  if (!/^[\w.][\w.-]*$/.test(e.alias ?? "")) return "the name: letters, digits, . _ - (no spaces)";
  if (!/^[\w.:%][\w.:%-]*$/.test(e.hostName ?? "")) return "the host: a name or an address";
  if (e.user !== undefined && !/^[\w.@$][\w.@$-]*$/.test(e.user)) return "the user: no spaces";
  if (e.port !== undefined && !(Number.isInteger(e.port) && e.port >= 1 && e.port <= 65535)) return "the port: 1–65535";
  if (e.identityFile !== undefined && (!e.identityFile.trim() || /[\r\n"]/.test(e.identityFile))) return "the key file: one path";
  if (e.proxyJump !== undefined && (!/^[\w.@:,%-]+$/.test(e.proxyJump) || e.proxyJump.split(/[,@]/).some((w) => w.startsWith("-")))) return "the jump host: host, user@host:port, more by commas";
  return null;
}

/** the lines of a block */
export function hostBlock(e: HostEntry): string[] {
  const q = (s: string) => (/\s/.test(s) ? `"${s}"` : s);
  return [
    SELFORGE_MARK,
    `Host ${e.alias}`,
    `    HostName ${e.hostName}`,
    ...(e.user ? [`    User ${e.user}`] : []),
    ...(e.port && e.port !== 22 ? [`    Port ${e.port}`] : []),
    ...(e.identityFile ? [`    IdentityFile ${q(e.identityFile)}`, "    IdentitiesOnly yes"] : []),
    ...(e.proxyJump ? [`    ProxyJump ${e.proxyJump}`] : []),
    ...(e.forwardX11 ? ["    ForwardX11 yes"] : []),
  ];
}

interface OwnBlock {
  entry: HostEntry;
  /** its lines: [from, to) */
  from: number;
  to: number;
}

/** the blocks SELforge wrote (the mark, then one Host of one name) */
export function ownBlocks(text: string): OwnBlock[] {
  const lines = text.split(/\r?\n/);
  const out: OwnBlock[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() !== SELFORGE_MARK) continue;
    const h = /^\s*Host\s+(\S+)\s*$/i.exec(lines[i + 1] ?? "");
    if (!h) continue;
    let to = i + 2;
    while (to < lines.length && lines[to].trim() !== SELFORGE_MARK && !/^\s*(Host|Match)\s/i.test(lines[to])) to++;
    // the blank lines after it are not its own
    let end = to;
    while (end > i + 2 && !lines[end - 1].trim()) end--;
    const entry: HostEntry = { alias: h[1], hostName: h[1] };
    for (const l of lines.slice(i + 2, end)) {
      const m = /^\s*(\S+?)(?:\s*=\s*|\s+)(.*)$/.exec(l);
      if (!m || m[1].startsWith("#")) continue;
      const v = splitArgs(m[2]).join(" ");
      const k = m[1].toLowerCase();
      if (k === "hostname") entry.hostName = v;
      else if (k === "user") entry.user = v;
      else if (k === "port") entry.port = Number(v) || undefined;
      else if (k === "identityfile") entry.identityFile = v;
      else if (k === "proxyjump") entry.proxyJump = v;
      else if (k === "forwardx11") entry.forwardX11 = /^yes$/i.test(v);
    }
    out.push({ entry, from: i, to: end });
    i = end - 1;
  }
  return out;
}

/**
 * The file with a host written: `was` (the name of a block SELforge wrote: changed in
 * place, renamed too), else a new block at the end. Throws when the name is a host of the file not written by
 * SELforge (that one is the user's to change).
 */
export function putHost(text: string, e: HostEntry, was?: string): string {
  const bad = checkHostEntry(e);
  if (bad) throw new Error(bad);
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const own = ownBlocks(text);
  const mine = was === undefined ? undefined : own.find((b) => b.entry.alias === was);
  if (was !== undefined && !mine) throw new Error(`${was}: not a host SELforge wrote (change it in the SSH config itself)`);
  if (e.alias !== was && configuredHosts(parseSshConfig(text)).includes(e.alias)) throw new Error(`${e.alias}: already a host of the SSH config`);
  if (mine) lines.splice(mine.from, mine.to - mine.from, ...hostBlock(e));
  else {
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    if (lines.length) lines.push("");
    lines.push(...hostBlock(e), "");
  }
  return lines.join(nl);
}

/** the file without a host SELforge wrote (and the blank line after it) */
export function dropHost(text: string, alias: string): string {
  const b = ownBlocks(text).find((x) => x.entry.alias === alias);
  if (!b) throw new Error(`${alias}: not a host SELforge wrote (change it in the SSH config itself)`);
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  lines.splice(b.from, b.to - b.from);
  // one blank line between what was before it and after it, as before
  if (b.from < lines.length && !lines[b.from].trim() && (b.from === 0 || !lines[b.from - 1].trim())) lines.splice(b.from, 1);
  return lines.join(nl);
}
