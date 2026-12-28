// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// SSH: the connections to the hosts of ~/.ssh/config (or user@host:port), their SFTP,
// commands, shells, tunnels (-L, -R, -D) and X11. Nothing is installed on the remote side.
//
// A connection that needs something of the user (a password, the passphrase of a key, the
// trust of a new host key) fails with SshNeed; the page asks and connects again with the
// answer. The answers are kept in memory while the server runs, so a dropped connection is
// made again without asking. A program may give a Keeper: a place of the system for the answers the
// user asked to be remembered; they are taken from there before the user is asked.

import { execFileSync, spawn } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { Duplex } from "node:stream";
import type { Client, ClientChannel, SFTPWrapper } from "ssh2";
import ssh2 from "./ssh2.js";
import { configuredHosts, parseSshConfig, resolveHost, type SshHostConfig } from "../shared/sshconfig.js";
import { captureOutput } from "./output.js";
import { hello, reply, request } from "./socks.js";
import { checkHostKey, fingerprint, hostToken, keyTypeOf, knownHostsLine, knownTypes, parseKnownHosts } from "./knownhosts.js";

// ssh2 is CommonJS: its parts from the default export
const { utils } = ssh2;

/** a folder in place of ~/.ssh (the tests: a config and known_hosts of their own) */
const testDir = process.env.VIEW_SSH_DIR ?? process.env.SELFORGE_SSH_DIR;
export const sshDir = testDir ?? path.join(os.homedir(), ".ssh");
const localUser = (() => {
  try {
    return os.userInfo().username;
  } catch {
    return process.env.USER ?? "";
  }
})();

export type Need =
  | { need: "hostkey"; host: string; fingerprint: string; keyType: string }
  | { need: "password"; host: string; prompt: string }
  | { need: "passphrase"; host: string; key: string };

export class SshNeed extends Error {
  constructor(readonly info: Need) {
    super(info.need === "hostkey" ? `unknown host key of ${info.host}` : `${info.need} needed for ${info.host}`);
  }
}

/** the host shows another key than the one known: no connection; the page may say more than the message */
export class HostKeyChanged extends Error {
  constructor(
    message: string,
    readonly info: { host: string; fingerprint: string; /** its name in known_hosts */ token: string },
  ) {
    super(message);
  }
}

export interface Answer {
  host: string;
  password?: string;
  passphrase?: string;
  key?: string;
  /** the fingerprint the user trusts */
  accept?: string;
  /** the password or the passphrase is given to the Keeper once it let the user in */
  remember?: boolean;
}

/** where secrets are remembered; `id`: "password:user@host:port" or "key:" and the file */
export interface Keeper {
  find(id: string): Promise<string | null>;
  keep(id: string, secret: string): Promise<unknown>;
  forget(id: string): Promise<unknown>;
}

interface Secrets {
  password?: string;
  passphrases: Map<string, string>;
  accepted?: string;
  /** to be remembered when they turn out right, by their ids */
  keep: Map<string, string>;
}

export interface TunnelInfo {
  /** none: a port of the host here (-L); "remote": a port of this computer there (-R); "socks": a proxy here (-D) */
  kind?: "remote" | "socks";
  localPort: number;
  remoteHost: string;
  remotePort: number;
  host: string;
  active: number;
}

/** the remote shell's quoting of one word */
export const q = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

const HOST_KEY_ALGOS = [
  "ssh-ed25519",
  "ecdsa-sha2-nistp256",
  "ecdsa-sha2-nistp384",
  "ecdsa-sha2-nistp521",
  "rsa-sha2-512",
  "rsa-sha2-256",
  "ssh-rsa",
] as const;
type HostKeyAlgo = (typeof HOST_KEY_ALGOS)[number];

/** the algorithms of the key types known_hosts has for the host first */
function hostKeyOrder(known: string[]): HostKeyAlgo[] {
  const pref = new Set<HostKeyAlgo>();
  for (const t of known) {
    if (t === "ssh-rsa") ["rsa-sha2-512", "rsa-sha2-256", "ssh-rsa"].forEach((a) => pref.add(a as HostKeyAlgo));
    else if ((HOST_KEY_ALGOS as readonly string[]).includes(t)) pref.add(t as HostKeyAlgo);
  }
  return [...pref, ...HOST_KEY_ALGOS.filter((a) => !pref.has(a))];
}

function readConfig() {
  const file = path.join(sshDir, "config");
  const text = existsSync(file) ? readFileSync(file, "utf8") : "";
  // Include: relative to ~/.ssh, a * in the file name
  const readInclude = (pattern: string): string[] => {
    const p = pattern.replace(/^~(?=\/)/, os.homedir());
    const abs = path.isAbsolute(p) ? p : path.join(sshDir, p);
    const dir = path.dirname(abs);
    const base = path.basename(abs);
    const re = new RegExp("^" + base.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$");
    try {
      return readdirSync(dir)
        .filter((n) => re.test(n))
        .sort()
        .map((n) => readFileSync(path.join(dir, n), "utf8"));
    } catch {
      return [];
    }
  };
  return parseSshConfig(text, readInclude);
}

export function hostConfig(alias: string): SshHostConfig {
  const c = resolveHost(readConfig(), alias, os.homedir(), localUser);
  // the tests: known_hosts in their own folder
  if (testDir) {
    const home = path.join(os.homedir(), ".ssh") + path.sep;
    c.userKnownHostsFiles = c.userKnownHostsFiles.map((f) => (f.startsWith(home) ? path.join(sshDir, f.slice(home.length)) : f));
    c.identityFiles = c.identityFiles.map((f) => (f.startsWith(home) ? path.join(sshDir, f.slice(home.length)) : f));
  }
  return c;
}

export function listHosts(): { alias: string; hostName: string; user?: string; port: number }[] {
  return configuredHosts(readConfig()).map((a) => {
    const c = hostConfig(a);
    return { alias: a, hostName: c.hostName, user: c.user, port: c.port };
  });
}

/** a command's stdio as the socket of a connection (ProxyCommand) */
function commandSocket(cmd: string): Duplex {
  const child = spawn("/bin/sh", ["-c", cmd], { stdio: ["pipe", "pipe", "inherit"] });
  const d = new Duplex({
    read() {
      child.stdout.resume();
    },
    write(chunk, _enc, cb) {
      child.stdin.write(chunk, cb);
    },
    final(cb) {
      child.stdin.end();
      cb();
    },
    destroy(err, cb) {
      child.kill();
      cb(err);
    },
  });
  child.stdout.on("data", (b: Buffer) => {
    if (!d.push(b)) child.stdout.pause();
  });
  child.stdout.on("end", () => d.push(null));
  child.on("error", (e) => d.destroy(e));
  return d;
}

/** the local X display: its socket and its cookie (xauth), or null */
/** the X server of this computer (DISPLAY), or null */
export function localX11(): { connect: () => net.Socket; cookie?: string } | null {
  const display = process.env.DISPLAY;
  if (!display) return null;
  const m = /^(.*):(\d+)(?:\.\d+)?$/.exec(display);
  if (!m) return null;
  const host = m[1];
  const n = Number(m[2]);
  let cookie: string | undefined;
  try {
    const out = execFileSync("xauth", ["list", display], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    cookie = /MIT-MAGIC-COOKIE-1\s+([0-9a-f]+)/i.exec(out)?.[1];
  } catch {
    /* no xauth: the server may not need a cookie */
  }
  const connect = !host || host === "unix" ? () => net.connect(`/tmp/.X11-unix/X${n}`) : () => net.connect(6000 + n, host);
  return { connect, cookie };
}

export class SshConn {
  client: Client | null = null;
  private sftpP: Promise<SFTPWrapper> | null = null;
  private connecting: Promise<void> | null = null;
  readonly tunnels = new Map<number, { server: net.Server; info: TunnelInfo; sockets: Set<net.Socket> }>();
  /** by the port on the host: those that go the other way (-R) */
  readonly reverse = new Map<number, TunnelInfo>();
  /** what goes through each of them now */
  private readonly carried = new Map<number, Set<net.Socket>>();
  /** the remote home: where a relative path starts */
  home = "/";

  constructor(
    readonly alias: string,
    private readonly manager: SshManager,
  ) {}

  get cfg(): SshHostConfig {
    return this.manager.config(this.alias);
  }

  get connected(): boolean {
    return !!this.client;
  }

  /** the computer slept since the connection was last used: it is asked before its next use */
  suspect = false;
  private checking: Promise<void> | null = null;

  /**
   * A connection that may have died while the computer slept (the host and the network went on
   * without it; the socket says nothing for minutes, every request waits): a channel is asked
   * for, and an answer of any kind within PROBE_MS keeps it; none: it is dropped, and the use
   * connects again (the answers kept). Without this ⟳ and everything else hung after a sleep.
   */
  private check(): Promise<void> {
    const c = this.client;
    if (!c || !this.suspect) return Promise.resolve();
    if (!this.checking)
      this.checking = new Promise<void>((resolve) => {
        let settled = false;
        const done = (alive: boolean) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (!alive && this.client === c) {
            this.client = null;
            this.sftpP = null;
            c.destroy();
          }
          resolve();
        };
        const timer = setTimeout(() => done(false), PROBE_MS);
        try {
          // refused (a host that runs no commands) is an answer too
          c.exec("true", (err, ch) => {
            if (!err) ch.close();
            done(true);
          });
        } catch {
          done(false);
        }
      }).finally(() => {
        this.suspect = false;
        this.checking = null;
      });
    return this.checking;
  }

  /** connected, again if the connection dropped (with the answers kept) */
  async ensure(): Promise<void> {
    if (this.client && this.suspect) await this.check();
    if (this.client) return;
    if (!this.connecting)
      this.connecting = this.manager
        .open(this.alias)
        .then((c) => {
          this.client = c;
          c.on("close", () => {
            if (this.client === c) {
              this.client = null;
              this.sftpP = null;
              this.again();
            }
          });
          c.on("tcp connection", (d, accept, reject) => {
            const info = this.reverse.get(d.destPort);
            if (!info) return reject();
            const s = net.connect(info.localPort, "127.0.0.1");
            s.once("error", () => reject());
            s.once("connect", () => {
              s.removeAllListeners("error");
              const ch = accept();
              info.active++;
              const all = this.carried.get(d.destPort) ?? new Set();
              this.carried.set(d.destPort, all.add(s));
              s.on("error", () => ch.close());
              // ended here without a word (the tunnel closed): the other side is told
              s.on("close", () => ch.close());
              ch.on("close", () => {
                info.active--;
                all.delete(s);
                s.destroy();
              });
              s.pipe(ch).pipe(s);
            });
          });
          // the host forgot them with the connection before
          for (const port of this.reverse.keys()) c.forwardIn("localhost", port, (err) => err && console.error(`${this.alias}: port ${port}: ${err.message}`));
          c.on("x11", (_info, accept, reject) => {
            const x = localX11();
            if (!x) return reject();
            const ch = accept();
            const s = x.connect();
            s.on("error", () => ch.close());
            ch.on("close", () => s.destroy());
            s.pipe(ch).pipe(s);
          });
        })
        .then(() => this.sftp())
        .then(
          (s) =>
            new Promise<void>((resolve) =>
              s.realpath(".", (err, p) => {
                if (!err) this.home = p;
                resolve();
              }),
            ),
        )
        .finally(() => {
          this.connecting = null;
        });
    return this.connecting;
  }

  async sftp(): Promise<SFTPWrapper> {
    if (this.suspect) await this.ensure();
    if (!this.sftpP) {
      const c = this.client;
      if (!c) await this.ensure();
      this.sftpP = new Promise((resolve, reject) => this.client!.sftp((err, s) => (err ? reject(err) : resolve(s))));
      this.sftpP.catch(() => (this.sftpP = null));
    }
    return this.sftpP;
  }

  /** a command; its output whole (at most `max` bytes); `input` to its standard input */
  async exec(
    cmd: string,
    opts: { max?: number; input?: string | Buffer; timeoutMs?: number; signal?: AbortSignal } = {},
  ): Promise<{ code: number; out: string; outBuf: Buffer; err: string; truncated?: boolean }> {
    await this.ensure();
    const max = opts.max ?? 64 << 20;
    return new Promise((resolve, reject) =>
      this.client!.exec(cmd, (err, ch) => {
        if (err) return reject(err);
        let timedOut = false;
        const stop = () => {
          ch.signal("TERM");
          ch.close();
        };
        const timer = setTimeout(() => {
          timedOut = true;
          stop();
        }, opts.timeoutMs ?? 120000);
        opts.signal?.addEventListener("abort", stop, { once: true });
        const output = captureOutput(max, stop);
        ch.on("data", output.stdout);
        ch.stderr.on("data", output.stderr);
        ch.on("close", (code: number | null) => {
          clearTimeout(timer);
          opts.signal?.removeEventListener("abort", stop);
          const result = output.result(timedOut ? 124 : (code ?? -1));
          if (timedOut) result.err += "\n(too long: stopped)";
          resolve({ ...result, outBuf: result.out, out: result.out.toString("utf8") });
        });
        ch.end(opts.input ?? "");
      }),
    );
  }

  /** a command's output as a stream (a download) */
  async execStream(cmd: string): Promise<ClientChannel> {
    await this.ensure();
    return new Promise((resolve, reject) => this.client!.exec(cmd, (err, ch) => (err ? reject(err) : resolve(ch))));
  }

  /** a login shell in a folder (or `command`, a whole script), in a pty; X11 forwarded when asked */
  async shell(cwd: string, cols: number, rows: number, x11: boolean, command?: string): Promise<ClientChannel> {
    await this.ensure();
    const x = x11 ? localX11() : null;
    if (x11) {
      // a display that does not answer (DISPLAY of an SSH session long gone): said, not hung on
      const ok =
        !!x &&
        (await new Promise<boolean>((resolve) => {
          const s = x.connect();
          const done = (v: boolean) => {
            clearTimeout(t);
            s.destroy();
            resolve(v);
          };
          const t = setTimeout(() => done(false), 1500);
          s.once("connect", () => done(true));
          s.once("error", () => done(false));
        }));
      if (!ok) throw new Error(`X11: the local display ${process.env.DISPLAY ?? "(DISPLAY not set)"} does not answer`);
    }
    const opts = {
      pty: { term: "xterm-256color", cols, rows },
      ...(x ? { x11: { single: false, screen: 0, ...(x.cookie ? { protocol: "MIT-MAGIC-COOKIE-1", cookie: x.cookie } : {}) } } : {}),
      // ssh2 forwards the agent per channel; its types miss the option
      ...(this.cfg.forwardAgent && process.env.SSH_AUTH_SOCK ? { agentForward: true } : {}),
    };
    const cmd = command ?? `cd ${q(cwd)} 2>/dev/null; exec "\${SHELL:-/bin/sh}" -l`;
    return new Promise((resolve, reject) => this.client!.exec(cmd, opts, (err, ch) => (err ? reject(err) : resolve(ch))));
  }

  /**
   * A local port to a port of (or seen from) the remote host. The same number as the remote
   * one when it is free here (the pages keep their address), else any.
   */
  async addTunnel(remotePort: number, remoteHost = "127.0.0.1", localPort?: number): Promise<TunnelInfo> {
    await this.ensure();
    for (const t of this.tunnels.values()) if (!t.info.kind && t.info.remotePort === remotePort && t.info.remoteHost === remoteHost) return t.info;
    const info: TunnelInfo = { localPort: 0, remoteHost, remotePort, host: this.alias, active: 0 };
    return this.listen(info, (sock) => this.carry(info, sock, remoteHost, remotePort), localPort ?? remotePort, !localPort);
  }

  /** a SOCKS5 proxy here: what goes through it goes out of the host (-D) */
  async addSocks(localPort?: number): Promise<TunnelInfo> {
    await this.ensure();
    for (const t of this.tunnels.values()) if (t.info.kind === "socks" && (!localPort || t.info.localPort === localPort)) return t.info;
    const info: TunnelInfo = { kind: "socks", localPort: 0, remoteHost: "", remotePort: 0, host: this.alias, active: 0 };
    const talk = (sock: net.Socket) => {
      let got: Buffer = Buffer.alloc(0);
      let step = hello;
      const late = setTimeout(() => sock.destroy(), 30_000);
      sock.on("close", () => clearTimeout(late));
      sock.on("error", () => sock.destroy());
      const data = (b: Buffer) => {
        got = Buffer.concat([got, b]);
        for (;;) {
          const x = step(got);
          if (x.is === "more") return;
          if (x.is === "no") return void sock.end(x.reply);
          got = x.rest;
          if (x.is === "hello") {
            sock.write(x.reply);
            step = request;
            continue;
          }
          clearTimeout(late);
          sock.off("data", data);
          sock.pause();
          if (got.length) sock.unshift(got);
          return this.carry(info, sock, x.host, x.port, (ok) => sock.write(reply(ok ? 0 : 5)));
        }
      };
      sock.on("data", data);
      sock.resume();
    };
    return this.listen(info, talk, localPort ?? 1080, !localPort);
  }

  /** a port of the host that leads to one of this computer (-R): on the host's own loopback, as sshd has it unless told otherwise */
  async addReverse(remotePort: number, localPort: number): Promise<TunnelInfo> {
    await this.ensure();
    const there = this.reverse.get(remotePort);
    if (there) {
      there.localPort = localPort;
      return there;
    }
    await new Promise<void>((resolve, reject) => this.client!.forwardIn("localhost", remotePort, (err) => (err ? reject(new Error(`${this.alias}: port ${remotePort} is taken there, or the host allows no such tunnels`)) : resolve())));
    const info: TunnelInfo = { kind: "remote", localPort, remoteHost: "localhost", remotePort, host: this.alias, active: 0 };
    this.reverse.set(remotePort, info);
    return info;
  }

  closeReverse(remotePort: number): boolean {
    if (!this.reverse.delete(remotePort)) return false;
    for (const s of this.carried.get(remotePort) ?? []) s.destroy();
    this.carried.delete(remotePort);
    try {
      this.client?.unforwardIn("localhost", remotePort, () => {});
    } catch {
      // the connection goes just now
    }
    return true;
  }

  private retry?: ReturnType<typeof setTimeout>;
  /** nothing here asks for a connection that only the host uses: it is made again while there is a tunnel for it */
  private again(): void {
    clearTimeout(this.retry);
    if (!this.reverse.size) return;
    this.retry = setTimeout(() => {
      if (this.client || !this.reverse.size) return;
      // what needs the user waits for the user
      this.ensure().catch((e) => e instanceof SshNeed || e instanceof HostKeyChanged || this.again());
    }, 5000);
    this.retry.unref();
  }

  /** a connection made here taken to a port seen from the host */
  private carry(info: TunnelInfo, sock: net.Socket, host: string, port: number, said?: (ok: boolean) => void): void {
    const fail = () => {
      said?.(false);
      sock.destroySoon();
    };
    this.ensure()
      .then(() =>
        this.client!.forwardOut("127.0.0.1", sock.remotePort ?? 0, host, port, (err, ch) => {
          if (err) return fail();
          said?.(true);
          info.active++;
          sock.on("error", () => ch.close());
          sock.on("close", () => ch.close());
          ch.on("close", () => {
            info.active--;
            sock.destroy();
          });
          sock.pipe(ch).pipe(sock);
          sock.resume();
        }),
      )
      .catch(fail);
  }

  private async listen(info: TunnelInfo, on: (sock: net.Socket) => void, port: number, orAny: boolean): Promise<TunnelInfo> {
    const sockets = new Set<net.Socket>();
    const server = net.createServer((sock) => {
      sockets.add(sock);
      sock.on("close", () => sockets.delete(sock));
      sock.pause();
      on(sock);
    });
    const listen = (port: number) =>
      new Promise<number>((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, "127.0.0.1", () => {
          server.off("error", reject);
          resolve((server.address() as net.AddressInfo).port);
        });
      });
    try {
      info.localPort = await listen(port);
    } catch (e) {
      if (!orAny) throw e;
      info.localPort = await listen(0);
    }
    this.tunnels.set(info.localPort, { server, info, sockets });
    return info;
  }

  closeTunnel(localPort: number): boolean {
    const t = this.tunnels.get(localPort);
    if (!t) return false;
    t.server.close();
    // a browser keeps its connection for the next page: closed is closed
    for (const s of t.sockets) s.destroy();
    this.tunnels.delete(localPort);
    return true;
  }

  close(): void {
    for (const p of [...this.tunnels.keys()]) this.closeTunnel(p);
    this.reverse.clear();
    clearTimeout(this.retry);
    this.client?.end();
    this.client = null;
    this.sftpP = null;
  }
}

/** the time a connection asked after a sleep has to answer */
const PROBE_MS = 5000;
/** a gap longer than this between two ticks of a timer: the computer slept (as awake.ts) */
const SLEEP_GAP_MS = 10_000;

export class SshManager {
  private readonly conns = new Map<string, SshConn>();
  private readonly secrets = new Map<string, Secrets>();
  /** where the answers are remembered, if the program has such a place */
  keeper?: Keeper;

  /** `config`: where a name leads (a program with hosts of its own beside ~/.ssh/config gives its own) */
  constructor(readonly config: (alias: string) => SshHostConfig = hostConfig) {
    // a sleep of the computer: every connection open is asked before its next use
    let last = Date.now();
    setInterval(() => {
      const now = Date.now();
      if (now - last > SLEEP_GAP_MS || now < last) for (const c of this.conns.values()) if (c.connected) c.suspect = true;
      last = now;
    }, 1000).unref();
  }

  get(alias: string): SshConn {
    let c = this.conns.get(alias);
    if (!c) this.conns.set(alias, (c = new SshConn(alias, this)));
    return c;
  }

  all(): SshConn[] {
    return [...this.conns.values()];
  }

  /** an answer of the user, kept for this host */
  answer(a: Answer): void {
    const s = this.secretsOf(a.host);
    if (a.password !== undefined) s.password = a.password;
    if (a.passphrase !== undefined && a.key) s.passphrases.set(a.key, a.passphrase);
    if (a.accept) s.accepted = a.accept;
    if (a.remember && a.password !== undefined) s.keep.set(this.passwordId(a.host), a.password);
    if (a.remember && a.passphrase !== undefined && a.key) s.keep.set(`key:${a.key}`, a.passphrase);
  }
  /** by where it leads, not by the name: the same name may lead to another host tomorrow */
  private passwordId(alias: string): string {
    const c = this.config(alias);
    return `password:${c.user ?? localUser}@${c.hostName}:${c.port}`;
  }
  /** the answer remembered for what is asked, given; false: there is none, or it was wrong */
  private async remembered(need: Need, tried: Set<string>): Promise<boolean> {
    if (!this.keeper || need.need === "hostkey") return false;
    const id = need.need === "password" ? this.passwordId(need.host) : `key:${need.key}`;
    if (tried.has(id)) {
      // refused: not tried again at every connection, which could lock the account
      await this.keeper.forget(id).catch(() => {});
      return false;
    }
    tried.add(id);
    const secret = await this.keeper.find(id).catch(() => null);
    if (secret === null) return false;
    this.answer(need.need === "password" ? { host: need.host, password: secret } : { host: need.host, passphrase: secret, key: need.key });
    return true;
  }

  private secretsOf(alias: string): Secrets {
    let s = this.secrets.get(alias);
    if (!s) this.secrets.set(alias, (s = { passphrases: new Map(), keep: new Map() }));
    return s;
  }

  /** a connected client to a host, through its jump hosts; SshNeed when something is missing */
  async open(alias: string, depth = 0): Promise<Client> {
    const tried = new Set<string>();
    for (;;)
      try {
        return await this.openOnce(alias, depth);
      } catch (e) {
        if (!(e instanceof SshNeed) || !(await this.remembered(e.info, tried))) throw e;
      }
  }

  private async openOnce(alias: string, depth: number): Promise<Client> {
    if (depth > 5) throw new Error("ProxyJump: too many hops");
    const cfg = this.config(alias);
    let sock: Duplex | undefined;
    const via: Client[] = [];
    if (cfg.proxyJump) {
      // a,b,c: connect to a, through it to b, through b to c, through c to the host
      const hops = cfg.proxyJump.split(",").map((h) => h.trim()).filter(Boolean);
      let prev = await this.open(hops[0], depth + 1);
      via.push(prev);
      const targets = [...hops.slice(1), alias];
      for (let i = 0; i < targets.length; i++) {
        const t = i === targets.length - 1 ? cfg : this.config(targets[i]);
        const ch = await new Promise<ClientChannel>((resolve, reject) =>
          prev.forwardOut("127.0.0.1", 0, t.hostName, t.port, (err, ch) => (err ? reject(err) : resolve(ch))),
        );
        if (i === targets.length - 1) sock = ch;
        else {
          prev = await this.connectOne(this.config(targets[i]), targets[i], ch);
          via.push(prev);
        }
      }
    } else if (cfg.proxyCommand) sock = commandSocket(cfg.proxyCommand);
    try {
      const c = await this.connectOne(cfg, alias, sock);
      // the hops end with the host's connection
      c.on("close", () => via.forEach((v) => v.end()));
      return c;
    } catch (e) {
      via.forEach((v) => v.end());
      throw e;
    }
  }

  private connectOne(cfg: SshHostConfig, alias: string, sock?: Duplex): Promise<Client> {
    const secrets = this.secretsOf(alias);
    const token = cfg.hostKeyAlias ?? hostToken(cfg.hostName, cfg.port);
    const knownText = cfg.userKnownHostsFiles.map((f) => (existsSync(f) ? readFileSync(f, "utf8") : "")).join("\n");
    const known = parseKnownHosts(knownText);
    const username = cfg.user ?? localUser;

    // the ways in, in OpenSSH's order: the agent, the keys, the password
    const agent = process.env.SSH_AUTH_SOCK;
    const methods: object[] = [];
    let lockedKey: string | null = null;
    if (agent && !(cfg.identitiesOnly && cfg.identityFiles.length)) methods.push({ type: "agent", username, agent });
    const keys = cfg.identityFiles.length
      ? cfg.identityFiles
      : ["id_ed25519", "id_ecdsa", "id_rsa"].map((n) => path.join(sshDir, n));
    for (const file of keys) {
      if (!existsSync(file)) continue;
      let data: Buffer;
      try {
        data = readFileSync(file);
      } catch {
        continue;
      }
      const passphrase = secrets.passphrases.get(file);
      const parsed = utils.parseKey(data, passphrase);
      if (parsed instanceof Error) {
        if (/encrypted|passphrase/i.test(parsed.message)) {
          lockedKey ??= file;
          if (passphrase !== undefined) {
            // a wrong one: asked again
            secrets.passphrases.delete(file);
            secrets.keep.delete(`key:${file}`);
          }
        }
        continue;
      }
      methods.push({ type: "publickey", username, key: data, passphrase });
    }
    if (secrets.password !== undefined) {
      const password = secrets.password;
      methods.push({ type: "password", username, password });
      methods.push({
        type: "keyboard-interactive",
        username,
        prompt: (_n: string, _i: string, _l: string, prompts: unknown[], finish: (r: string[]) => void) => finish(prompts.map(() => password)),
      });
    }
    if (!methods.length) methods.push({ type: "none", username });

    return new Promise((resolve, reject) => {
      const c = new ssh2.Client();
      let need: Need | null = null;
      let triedPassword = false;
      c.on("ready", () => {
        up = true;
        resolve(c);
        for (const [id, secret] of secrets.keep) {
          // a password that was not asked for may be wrong
          if (id.startsWith("password:") && !triedPassword) continue;
          secrets.keep.delete(id);
          void this.keeper?.keep(id, secret).catch((e: Error) => console.error(`not remembered: ${e.message}`));
        }
      });
      let up = false;
      c.on("error", (err: Error & { level?: string }) => {
        // later nobody waits for it: written down, or a lost connection has no reason
        if (up) return console.error(`${alias}: the connection ended: ${err.level ? `${err.level}: ` : ""}${err.stack ?? err.message}`);
        if (need) return reject(new SshNeed(need));
        if (err.level === "client-authentication") {
          // a key that could not be read without its passphrase first, then the password
          if (lockedKey) return reject(new SshNeed({ need: "passphrase", host: alias, key: lockedKey }));
          if (triedPassword) {
            // wrong: asked again
            secrets.password = undefined;
            secrets.keep.delete(this.passwordId(alias));
          }
          return reject(new SshNeed({ need: "password", host: alias, prompt: `${username}@${cfg.hostName}'s password` }));
        }
        reject(err);
      });
      c.connect({
        sock,
        host: sock ? undefined : cfg.hostName,
        port: sock ? undefined : cfg.port,
        username,
        readyTimeout: (cfg.connectTimeout ?? 20) * 1000,
        keepaliveInterval: (cfg.serverAliveInterval ?? 30) * 1000,
        keepaliveCountMax: 4,
        agent,
        agentForward: !!(cfg.forwardAgent && agent),
        algorithms: { serverHostKey: hostKeyOrder(knownTypes(known, token)) },
        hostVerifier: (key: Buffer) => {
          const verdict = checkHostKey(known, token, key);
          if (verdict === "ok") return true;
          const fp = fingerprint(key);
          if (verdict === "unknown" && secrets.accepted === fp) {
            // trusted now: into known_hosts, as ssh does
            try {
              const file = cfg.userKnownHostsFiles[0];
              mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
              appendFileSync(file, knownHostsLine(token, key) + "\n", { mode: 0o600 });
            } catch (e) {
              console.error(`known_hosts: ${(e as Error).message}`);
            }
            return true;
          }
          if (verdict === "unknown") need = { need: "hostkey", host: alias, fingerprint: fp, keyType: keyTypeOf(key) };
          else
            reject(
              verdict === "revoked"
                ? new Error(`the host key of ${alias} is revoked`)
                : new HostKeyChanged(`THE HOST KEY OF ${alias} HAS CHANGED (${fp}): someone may be in between. If the host was reinstalled: ssh-keygen -R ${token}`, { host: alias, fingerprint: fp, token }),
            );
          return false;
        },
        authHandler: (_left, _partial, next) => {
          const m = methods.shift() as { type: string } | undefined;
          if (m?.type === "password") triedPassword = true;
          next((m ?? false) as Parameters<typeof next>[0]);
        },
      });
    });
  }

  closeAll(): void {
    for (const c of this.conns.values()) c.close();
  }
}
