// View-Shell/upgrade/server/upgrade.ts: in every program as the submodule src/view-shell
// (upgrade/README.md); not changed in a program.
//
// The application updating itself from its GitHub Release, the same file in every viewer of
// Start View (CAD View, PDF View, FITS View, …): a viewer used without Start View updates too.
//
// The latest release is looked for in <repository>-release (public, no token needed: where
// tools/mk_release.sh publishes), read from GitHub's web pages as a person reads them (web.ts:
// not api.github.com, whose 60 questions an hour per address run out), else in the repository
// itself (private: the API with GITHUB_TOKEN, GH_TOKEN or `gh auth token`). When it is newer than this one and there is a package for the
// way this one was installed, the page offers it; fetched on a click, checked against the
// SHA-256 of the release notes, installed, then "start the new version" runs it with the same
// arguments (a new window on the same files) and this one stops (Windows: at once, no click,
// once the page has no unsaved files):
// - AppImage: the new one renamed over it (the same path)
// - .deb (/opt/<id>): installed with pkexec apt-get (the desktop asks for the password)
// - Windows installer (<dir>\uninstall.exe): its setup.exe run silently once this process is
//   gone (its files are in use until then): the page says "fetched", not "installed"
// - macOS (install.sh of the tar.gz in /opt/<id> or ~/.local/opt/<id>): the new install.sh
//   (osascript with administrator privileges for /opt); a release without the tar.gz (a program
//   of a window only): its application of the .zip into Applications, opened, the old folder and
//   its link on the PATH removed once this one stops
// - macOS application (<name>.app dragged out of the release's .zip, e.g. into Applications): the
//   new .app of the .zip copied next to it and put in its place (osascript with administrator
//   privileges only when its folder is not the user's to change), then opened anew
// - anything else (a checkout, a zip unpacked by hand): only the release is shown
// The choices of the page (do not check, skip a version) are kept in <cache>/upgrade.json: the
// port, and with it the storage of the browser, changes at every start.
//
//   const upgrade = registerUpgrade(app, { id: "fits-viewer", repo: "FITS-View", version, root: packageRoot(here), cache, stop })
//   registerAbout(app, { version, root: packageRoot(here), latest: upgrade.latest })   (about/server/about.ts)

import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { accessSync, chmodSync, constants, copyFileSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream } from "node:stream/web";
import type { FastifyInstance } from "fastify";
import { OWNER, type WebKept, fetchWebAsset, webLatest } from "./web.js";

const API = "https://api.github.com";

export interface UpgradeOptions {
  /** the command: fits-viewer */
  id: string;
  /** its repository: FITS-View */
  repo: string;
  /** the version of this one (packaging/version.sh: 1.2 at the tag) */
  version: string;
  /** the folder of package.json: <prefix>/lib/<id> of a package, the checkout */
  root: string;
  /** the cache folder of the application (upgrade.json, the downloads) */
  cache: string;
  /** stops this server and process (the new one runs already, or `then` starts it) */
  stop: (then?: () => void) => void;
}

export type Install = "appimage" | "deb" | "windows" | "mac" | "macapp" | "other";

interface Asset {
  /** of the API (a private repository): fetched by it with the token */
  id?: number;
  name: string;
  size: number;
  /** of the web (<repository>-release): fetched from it without a token */
  url?: string;
}
interface Rel {
  repo: string;
  tag: string;
  url: string;
  notes: string;
  assets: Asset[];
}

/** what the page is told */
export interface UpgradeState {
  version: string;
  install: Install;
  /** the latest release, when there is one */
  latest?: { tag: string; version: string; url: string; asset?: string; size?: number };
  /** newer than this one, not skipped, checking not turned off */
  offer: boolean;
  /** it can be installed from here (else only the link) */
  installable: boolean;
  check: boolean;
  skipped?: string;
  /** the fetch and the install: the bytes so far; ready: the new version is in place (onRestart:
   *  fetched, installed by "start the new version": Windows) */
  progress?: { done: number; total: number; ready?: boolean; error?: string; onRestart?: boolean };
}

/** the latest release as Help › About shows it (about/server/about.ts) */
export interface LatestRelease {
  tag: string;
  /** the tag without its v */
  version: string;
  url: string;
  /** its notes (the list of its changes in them) */
  notes?: string;
  /** a package for this installation: the update action can install it */
  installable?: boolean;
}

/** what registerUpgrade gives the rest of the server */
export interface Upgrade {
  /** the latest release (GitHub asked at the start, as for the offer, its answer believed a while; when the checks are off, at the first call) */
  latest: () => Promise<LatestRelease | undefined>;
}

/** the folder of the package.json above `from` (the built server: dist/server, dist/node/server, …) */
export function packageRoot(from: string): string {
  for (let d = from; ; d = path.dirname(d)) {
    if (existsSync(path.join(d, "package.json"))) return d;
    if (path.dirname(d) === d) return from;
  }
}

/** root is a folder under dir (both as they really are: no links) */
function under(root: string, dir: string | undefined): boolean {
  if (!dir) return false;
  const real = (p: string) => {
    try {
      return realpathSync(p);
    } catch {
      return path.resolve(p);
    }
  };
  const d = real(dir);
  return real(root).startsWith(d.endsWith(path.sep) ? d : d + path.sep);
}

/**
 * The application bundle this one runs in: <name>.app/Contents/Resources/lib/<id> (the .zip of
 * the release, dragged into Applications or anywhere else). Not one macOS runs from a copy of
 * its own (App Translocation: opened where it was downloaded, still marked as downloaded),
 * which is read only and gone with the process.
 */
export function appBundle(id: string, root: string): string | undefined {
  const bundle = path.resolve(root, "..", "..", "..", "..");
  if (!bundle.endsWith(".app") || path.relative(bundle, path.resolve(root)) !== path.join("Contents", "Resources", "lib", id)) return undefined;
  if (bundle.includes("/AppTranslocation/") || !existsSync(path.join(bundle, "Contents", "Info.plist"))) return undefined;
  return bundle;
}

/** how this one was installed */
export function installKind(id: string, root: string, env = process.env, platform = process.platform): Install {
  // an AppImage: $APPIMAGE is its file and $APPDIR where it is mounted, this one's files under
  // it. $APPIMAGE alone is not enough: a program started from the terminal of another AppImage
  // inherits it, and the update would be renamed over that other application
  if (platform === "linux" && env.APPIMAGE && existsSync(env.APPIMAGE) && under(root, env.APPDIR)) return "appimage";
  if (existsSync(path.join(root, ".git"))) return "other";
  if (platform === "linux" && root.startsWith(`/opt/${id}/`)) return "deb";
  if (platform === "win32" && existsSync(path.join(root, "..", "..", "uninstall.exe"))) return "windows";
  if (platform === "darwin" && existsSync(path.join(root, "..", "..", "install.sh"))) {
    const prefix = path.resolve(root, "..", "..");
    if (prefix === `/opt/${id}` || prefix === path.join(os.homedir(), ".local", "opt", id)) return "mac";
  }
  if (platform === "darwin" && appBundle(id, root)) return "macapp";
  return "other";
}

/** the package of the release for the installation, among its files */
export function assetFor(id: string, kind: Install, names: string[], arch = process.arch): string | undefined {
  const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const img = arch === "x64" ? "x86_64" : arch === "arm64" ? "aarch64" : undefined;
  const deb = arch === "x64" ? "amd64" : arch === "arm64" ? "arm64" : undefined;
  const re =
    kind === "appimage" && img
      ? new RegExp(`^${esc}-[0-9][^/]*-${img}\\.AppImage$`)
      : kind === "deb" && deb
        ? new RegExp(`^${esc}_[0-9][^/]*_${deb}\\.deb$`)
        : kind === "windows" && arch === "x64"
          ? new RegExp(`^${esc}-[0-9][^/]*-win64-setup\\.exe$`)
          : kind === "mac" && (arch === "arm64" || arch === "x64")
            ? // the tar.gz; a release without it (a program of a window only): its application, the
              // .zip, into Applications in place of the tar.gz's folder
              names.some((n) => new RegExp(`^${esc}-[0-9][^/]*-macos-${arch}\\.tar\\.gz$`).test(n))
              ? new RegExp(`^${esc}-[0-9][^/]*-macos-${arch}\\.tar\\.gz$`)
              : new RegExp(`^${esc}-[0-9][^/]*-macos-${arch}\\.zip$`)
            : kind === "macapp" && (arch === "arm64" || arch === "x64")
              ? new RegExp(`^${esc}-[0-9][^/]*-macos-${arch}\\.zip$`)
              : undefined;
  return re ? names.find((n) => re.test(n) && !n.includes("latest")) : undefined;
}

/** the SHA-256 of a file in the table of the release notes: | `file` | size | `sha-256` | */
export function shaInNotes(notes: string, file: string): string | undefined {
  return notes
    .split("\n")
    .find((l) => l.includes("`" + file + "`"))
    ?.match(/\b[0-9a-f]{64}\b/)?.[0];
}

/**
 * a is newer than b: by the numbers (0.10 > 0.9; 1.2 = 1.2.0), and of the same numbers the
 * release is newer than what came before it (1.2 > 1.2-rc2 > 1.2-rc1). The commits after a
 * tag ("+3.gabc") do not count: 1.2 > 1.2+3.gabc is not.
 */
export function newer(a: string, b: string): boolean {
  const parse = (v: string) => {
    const m = /^v?([0-9]+(?:\.[0-9]+)*)(.*)$/.exec(v.trim());
    return { nums: (m?.[1] ?? "").split(".").filter(Boolean).map(Number), pre: ((m?.[2] ?? "").split("+")[0] ?? "").replace(/^[-~._]+/, "") };
  };
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < Math.max(x.nums.length, y.nums.length); i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d) return d > 0;
  }
  if (x.pre === y.pre || !y.pre) return false;
  return !x.pre || x.pre.localeCompare(y.pre, "en", { numeric: true }) > 0;
}

let ghToken: Promise<string | undefined> | undefined;
function token(): Promise<string | undefined> {
  const t = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (t) return Promise.resolve(t);
  ghToken ??= new Promise((resolve) =>
    execFile("gh", ["auth", "token"], { timeout: 5000, windowsHide: true, encoding: "utf8" }, (err, out) => resolve(err ? undefined : out.trim() || undefined)),
  );
  return ghToken;
}

const headers = (t?: string): Record<string, string> => ({
  Accept: "application/vnd.github+json",
  "X-GitHub-Api-Version": "2022-11-28",
  "User-Agent": "start-view-viewer",
  ...(t ? { Authorization: `Bearer ${t}` } : {}),
});

/** a running program looks for a new release this often (GitHub's web pages: no limit of questions) */
export const CHECK_MS = 5 * 60000;

/** a 404 of the API (no release of the private repository) is believed this long */
const MISSING_MS = 60 * 60000;

interface Asked {
  /** what the web said of <repository>-release, and when (web.ts) */
  web?: Record<string, WebKept>;
  /** the API's answers by address with their ETag: an unchanged one (304) is not counted by GitHub */
  known?: Record<string, { etag: string; rel: Rel }>;
  /** the API's addresses without a release, and when */
  missing?: Record<string, number>;
  /** GitHub's limit of the token reached (5000 an hour): nothing asked with it before this */
  pausedToken?: number;
}

/**
 * the latest release: of <repo>-release, read from GitHub's web pages (public, no token, no
 * limit of questions), else of the repository itself by the API, asked only with a token
 * (private: without one it is never seen); the answers kept in `file` between runs, the web's
 * believed for FRESH_MS of web.ts unless `force`
 */
export async function latestRelease(
  repo: string,
  file?: string,
  f: typeof fetch = fetch,
  tokenOf: () => Promise<string | undefined> = token,
  force = false,
): Promise<Rel | undefined> {
  let kept: Asked = {};
  try {
    if (file) kept = JSON.parse(readFileSync(file, "utf8")) as Asked;
  } catch {
    // none yet
  }
  const web = kept.web ?? {};
  const known = kept.known ?? {};
  const missing = kept.missing ?? {};
  const keep = () => {
    if (!file) return;
    try {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file + ".tmp", JSON.stringify({ web, known, missing, pausedToken: kept.pausedToken } satisfies Asked));
      renameSync(file + ".tmp", file);
    } catch {
      // only a cache
    }
  };
  let pub: Rel | null;
  try {
    pub = await webLatest(`${repo}-release`, web, { force, f });
  } finally {
    keep();
  }
  if (pub) return pub;
  // the private repository: the API, with a token only
  if ((kept.pausedToken ?? 0) > Date.now()) throw new Error("GitHub: the limit of questions of the token, for now");
  const t = await tokenOf();
  if (!t) return undefined;
  const url = `${API}/repos/${OWNER}/${repo}/releases/latest`;
  if (!force && Date.now() - (missing[url] ?? 0) < MISSING_MS) return undefined;
  const h = headers(t);
  const k = known[url];
  if (k) h["If-None-Match"] = k.etag;
  const r = await f(url, { headers: h, signal: AbortSignal.timeout(8000) });
  if (r.status === 304 && k) return k.rel;
  if (r.status === 404) {
    missing[url] = Date.now();
    delete known[url];
    keep();
    return undefined;
  }
  if ((r.status === 403 || r.status === 429) && r.headers.get("x-ratelimit-remaining") === "0") {
    kept.pausedToken = Number(r.headers.get("x-ratelimit-reset") ?? 0) * 1000 || Date.now() + 15 * 60000;
    keep();
    throw new Error("GitHub: the limit of questions of the token, for now");
  }
  if (!r.ok) throw new Error(`GitHub: ${r.status} ${r.statusText}`);
  const j = (await r.json()) as { tag_name: string; html_url: string; body?: string; assets?: { id: number; name: string; size: number }[] };
  const rel: Rel = { repo, tag: j.tag_name, url: j.html_url, notes: j.body ?? "", assets: (j.assets ?? []).map(({ id, name, size }) => ({ id, name, size })) };
  const etag = r.headers.get("etag");
  if (etag) known[url] = { etag, rel };
  delete missing[url];
  keep();
  return rel;
}

/**
 * The package installed as root from a copy root owns: the fetched file lies in the user's
 * cache, where another process of the same user could swap it between the check of its SHA-256
 * and the install, which runs as root (audit-11-16, S-1). Copied into a new folder of root's
 * first, checked there again, installed from there. $1: the file, $2: its SHA-256.
 */
export const DEB_ROOT_SH = [
  "set -e",
  'd=$(mktemp -d /var/tmp/upgrade.XXXXXX); trap \'rm -rf "$d"\' EXIT',
  'cp -- "$1" "$d/package.deb"',
  'echo "$2  $d/package.deb" | /usr/bin/sha256sum -c --quiet -',
  '/usr/bin/apt-get install -y --allow-downgrades "$d/package.deb"',
].join("\n");
/** the same for the tar.gz of macOS: unpacked and its install.sh run from root's copy */
export const MAC_ROOT_SH = [
  "set -e",
  'd=$(mktemp -d /private/tmp/upgrade.XXXXXX); trap \'rm -rf "$d"\' EXIT',
  'cp -- "$1" "$d/package.tar.gz"',
  '[ "$(/usr/bin/shasum -a 256 "$d/package.tar.gz" | cut -d" " -f1)" = "$2" ] || { echo "the package is not the one checked" >&2; exit 1; }',
  '/usr/bin/tar -xzf "$d/package.tar.gz" -C "$d"',
  // not exec: the trap takes root's copy away once install.sh is done
  'for i in "$d"/*/install.sh; do if [ -f "$i" ]; then /bin/bash "$i"; exit $?; fi; done',
  'echo "the package has no install.sh" >&2; exit 1',
].join("\n");

/**
 * The application of the .zip put in the place of this one: $1 the .zip, $2 its SHA-256, $3 the
 * bundle (/Applications/Mosaic View.app), $4 its owner (uid:gid, when run as root). Unpacked in a
 * folder of its own (the user's, or root's when run as root: the same check as MAC_ROOT_SH),
 * copied next to the bundle (the same disk), then the two renamed: the old one back in its place
 * when the new one cannot be. The running one keeps its open files until it stops.
 */
export const MAC_APP_SH = [
  "set -e",
  'd=$(mktemp -d /private/tmp/upgrade.XXXXXX); trap \'rm -rf "$d"\' EXIT',
  'cp -- "$1" "$d/package.zip"',
  '[ "$(/usr/bin/shasum -a 256 "$d/package.zip" | cut -d" " -f1)" = "$2" ] || { echo "the package is not the one checked" >&2; exit 1; }',
  '/usr/bin/ditto -x -k "$d/package.zip" "$d/new"',
  'for a in "$d"/new/*.app; do [ -f "$a/Contents/Info.plist" ] && break; done',
  '[ -f "$a/Contents/Info.plist" ] || { echo "the package has no application" >&2; exit 1; }',
  'rm -rf "$3.new" "$3.old"',
  '/usr/bin/ditto "$a" "$3.new"',
  '[ "$(id -u)" != 0 ] || chown -R "$4" "$3.new"',
  'mv "$3" "$3.old"',
  'mv "$3.new" "$3" || { mv "$3.old" "$3"; exit 1; }',
  'rm -rf "$3.old"',
].join("\n");

/**
 * The application of the .zip put into a folder ($3: /Applications), beside any other: $1 the
 * .zip, $2 its SHA-256. Checked and unpacked as MAC_APP_SH; prints where the application is.
 */
export const MAC_APP_INTO_SH = [
  "set -e",
  'd=$(mktemp -d /private/tmp/upgrade.XXXXXX); trap \'rm -rf "$d"\' EXIT',
  'cp -- "$1" "$d/package.zip"',
  '[ "$(/usr/bin/shasum -a 256 "$d/package.zip" | cut -d" " -f1)" = "$2" ] || { echo "the package is not the one checked" >&2; exit 1; }',
  '/usr/bin/ditto -x -k "$d/package.zip" "$d/new"',
  'for a in "$d"/new/*.app; do [ -f "$a/Contents/Info.plist" ] && break; done',
  '[ -f "$a/Contents/Info.plist" ] || { echo "the package has no application" >&2; exit 1; }',
  'mkdir -p "$3"; b="$3/$(basename "$a")"',
  'rm -rf "$b.new"; /usr/bin/ditto "$a" "$b.new"',
  'rm -rf "$b.old"; [ ! -e "$b" ] || mv "$b" "$b.old"',
  'mv "$b.new" "$b" || { [ ! -e "$b.old" ] || mv "$b.old" "$b"; exit 1; }',
  'rm -rf "$b.old"',
  'echo "$b"',
].join("\n");

/** the tar.gz's folder ($1) and its link on the PATH ($2, only when it is the folder's) removed */
export const MAC_UNINSTALL_SH = '/bin/rm -rf "$1"; case "$(/usr/bin/readlink "$2")" in "$1"/*) /bin/rm -f "$2" ;; esac';

/** a fetch that gives nothing for this long is given up (the page can ask again) */
const STALL_MS = 60_000;

/** a script run by /bin/sh as root, its arguments each quoted: macOS asks for the password */
const asAdmin = (script: string, ...args: string[]) =>
  run("osascript", [
    "-e", "on run argv",
    "-e", 'set c to "/bin/sh -c " & quoted form of (item 1 of argv) & " sh"',
    "-e", "repeat with i from 2 to count of argv",
    "-e", 'set c to c & " " & quoted form of (item i of argv)',
    "-e", "end repeat",
    "-e", "do shell script c with administrator privileges",
    "-e", "end run",
    script, ...args,
  ]);

/** the user may change it (rename it, write in it) */
const writable = (p: string) => {
  try {
    accessSync(p, constants.W_OK);
    return true;
  } catch {
    return false;
  }
};

const run = (cmd: string, args: string[]) =>
  new Promise<void>((resolve, reject) =>
    execFile(cmd, args, { windowsHide: true, maxBuffer: 1 << 24 }, (err, _o, stderr) => (err ? reject(new Error(`${cmd}: ${(stderr || err.message).trim().split("\n").slice(-2).join(" ")}`)) : resolve())),
  );

const runOut = (cmd: string, args: string[]) =>
  new Promise<string>((resolve, reject) =>
    execFile(cmd, args, { windowsHide: true, maxBuffer: 1 << 24 }, (err, out, stderr) => (err ? reject(new Error(`${cmd}: ${(stderr || err.message).trim().split("\n").slice(-2).join(" ")}`)) : resolve(out))),
  );

export function registerUpgrade(app: FastifyInstance, o: UpgradeOptions): Upgrade {
  const kind = installKind(o.id, o.root);
  const settingsFile = path.join(o.cache, "upgrade.json");
  const settings = (): { check?: boolean; skip?: string } => {
    try {
      return JSON.parse(readFileSync(settingsFile, "utf8"));
    } catch {
      return {};
    }
  };
  const save = (s: { check?: boolean; skip?: string }) => {
    mkdirSync(o.cache, { recursive: true });
    writeFileSync(settingsFile, JSON.stringify({ ...settings(), ...s }));
  };

  let rel: Rel | undefined;
  let at = 0;
  let loading: Promise<void> | undefined;
  // force: even with the checks off; ask: past the web's answer believed a while (⟳)
  const look = (force = false, ask = force) => {
    if (settings().check === false && !force) return Promise.resolve();
    // every CHECK_MS (the timer below), the web's answer believed a while (web.ts); at once when
    // asked (the box, the settings, Help › About's Check for updates)
    if (!force && at && Date.now() - at < CHECK_MS - 1000) return Promise.resolve();
    loading ??= latestRelease(o.repo, path.join(o.cache, "upgrade-release.json"), fetch, token, ask)
      .then((r) => {
        rel = r;
      })
      .catch(() => {
        // offline, rate limited: quietly, nothing offered this time
      })
      .finally(() => {
        at = Date.now();
        loading = undefined;
      });
    return loading;
  };
  // at the start, in the background: opening the file does not wait for GitHub; then every
  // CHECK_MS, so a program left open sees a new release too (the page asks /api/upgrade as often)
  void look();
  setInterval(() => void look(), CHECK_MS).unref();

  let progress: UpgradeState["progress"];
  let restart: (() => void) | undefined;
  /**
   * Windows: the helper, started as soon as the page says go, before the answer: the page then
   * closes its window, and the job of <id>.exe ends this server with it. Started by the 300 ms
   * timer (a server busy longer than the page's 800 ms, the timer late), it never ran: the
   * program closed, nothing installed, nothing started, no <id>-upgrade.log
   */
  let launch: (() => void) | undefined;

  const state = (): UpgradeState => {
    const s = settings();
    const v = rel?.tag.replace(/^v/, "");
    const asset = rel ? assetFor(o.id, kind, rel.assets.map((a) => a.name)) : undefined;
    const isNewer = !!v && newer(v, o.version);
    return {
      version: o.version,
      install: kind,
      latest: rel && v ? { tag: rel.tag, version: v, url: rel.url, asset, size: rel.assets.find((a) => a.name === asset)?.size } : undefined,
      offer: isNewer && s.check !== false && s.skip !== v,
      installable: isNewer && !!asset,
      check: s.check !== false,
      skipped: s.skip,
      progress,
    };
  };

  /** the package: fetched next to `dir`, its SHA-256 checked; the path of the part file */
  const fetchPackage = async (r: Rel, name: string, dir: string): Promise<string> => {
    const asset = r.assets.find((a) => a.name === name)!;
    const sha = shaInNotes(r.notes, name);
    if (!sha) throw new Error(`the notes of ${r.tag} give no SHA-256 of ${name}`);
    progress = { done: 0, total: asset.size };
    mkdirSync(dir, { recursive: true });
    const part = path.join(dir, name + ".part");
    const t = asset.id !== undefined ? await token() : undefined;
    // a connection that went silent (a sleep, a network gone) would leave the fetch "under way"
    // for good, and the page could not ask again: given up after a while without a byte
    const ctl = new AbortController();
    const stalled = new Error(`${name}: nothing from GitHub for ${STALL_MS / 1000} s; try again`);
    let watch: NodeJS.Timeout | undefined;
    const alive = () => {
      clearTimeout(watch);
      watch = setTimeout(() => ctl.abort(stalled), STALL_MS);
    };
    alive();
    try {
      // <repository>-release: its address on the web, no token; the private repository: by the
      // API with the token. GitHub redirects to its storage; fetch drops the token there
      const res = asset.url
        ? await fetchWebAsset(asset.url, ctl.signal)
        : await fetch(`${API}/repos/${OWNER}/${r.repo}/releases/assets/${asset.id}`, { headers: { ...headers(t), Accept: "application/octet-stream" }, signal: ctl.signal });
      if (!res.ok || !res.body) throw new Error(`GitHub: ${res.status} ${res.statusText}`);
      const hash = createHash("sha256");
      const p = progress;
      const meter = new Transform({
        transform: (chunk: Buffer, _e, cb) => {
          alive();
          hash.update(chunk);
          p.done += chunk.length;
          cb(null, chunk);
        },
      });
      await pipeline(Readable.fromWeb(res.body as ReadableStream<Uint8Array>), meter, createWriteStream(part), { signal: ctl.signal });
      const got = hash.digest("hex");
      if (got !== sha) throw new Error(`${name}: SHA-256 ${got}, the release says ${sha}`);
    } catch (e) {
      rmSync(part, { force: true });
      throw ctl.signal.aborted ? stalled : e;
    } finally {
      clearTimeout(watch);
    }
    return part;
  };

  const upgrade = async () => {
    const r = rel;
    const name = r && assetFor(o.id, kind, r.assets.map((a) => a.name));
    if (!r || !name) throw new Error("no package of the release for this installation");
    // the new process: the same arguments (the files, --app): a new window on them
    const args = process.argv.slice(2);
    const dl = path.join(o.cache, "upgrade");
    if (kind === "appimage") {
      const image = process.env.APPIMAGE!;
      const part = await fetchPackage(r, name, path.dirname(image));
      chmodSync(part, statSync(image).mode | 0o755);
      renameSync(part, image); // the running one keeps its file open
      restart = () => {
        spawn(image, args, { detached: true, stdio: "ignore" }).unref();
        o.stop();
      };
    } else if (kind === "deb") {
      const part = await fetchPackage(r, name, dl);
      const file = path.join(dl, name);
      renameSync(part, file);
      if (!existsSync("/usr/bin/pkexec")) throw new Error(`no pkexec here: sudo apt install ${file}, then start it again`);
      await run("/usr/bin/pkexec", ["/bin/sh", "-c", DEB_ROOT_SH, "sh", file, shaInNotes(r.notes, name)!]);
      rmSync(file, { force: true });
      restart = () => {
        spawn(`/opt/${o.id}/bin/${o.id}`, args, { detached: true, stdio: "ignore" }).unref();
        o.stop();
      };
    } else if (kind === "windows") {
      const part = await fetchPackage(r, name, dl);
      const setup = path.join(dl, name);
      rmSync(setup, { force: true });
      renameSync(part, setup);
      // once this process and the <id>.exe showing it are gone: the installer, then the new one;
      // by a copy of <id>.exe (packaging/windows/launcher.c, --run-upgrade: the installer replaces
      // the program itself), detached (a child that is not ends with this process on Windows),
      // a program without a console: nothing shows but the new version
      const exe = path.resolve(o.root, "..", "..", `${o.id}.exe`);
      // a name of its own each time: a helper of an earlier try may still run (waiting for the
      // processes to end, or its message box left open) and Windows keeps its file locked, so
      // copying over it failed (EBUSY); the earlier copies go when they can
      for (const f of readdirSync(dl))
        if (f.startsWith(`${o.id}-upgrade`) && f.endsWith(".exe"))
          try {
            rmSync(path.join(dl, f), { force: true });
          } catch {
            // still running: left for the next time
          }
      const helper = path.join(dl, `${o.id}-upgrade-${Date.now()}.exe`);
      copyFileSync(exe, helper);
      const launcher = process.env.VIEW_LAUNCHER_PID ?? "0";
      // started before the stop, before the answer to the page (launch): the window of <id>.exe
      // may close first (the page closes it), and its job ends this server with it; the helper
      // waits for this process to end
      launch = () =>
        spawn(helper, ["--run-upgrade", String(process.pid), launcher, setup, exe, ...args], { detached: true, stdio: "ignore" })
          .on("error", (e) => console.error(`upgrade: ${helper} did not start: ${e.message}`))
          .unref();
      restart = () => o.stop();
      // fetched only: the installer runs once this one is gone
      progress = { ...progress!, ready: true, onRestart: true };
      return;
    } else if (kind === "mac" && name.endsWith(".zip")) {
      // from the tar.gz to the application: into Applications (the user's own when not allowed there)
      const prefix = path.resolve(o.root, "..", "..");
      const user = prefix.startsWith(path.join(os.homedir(), ".local"));
      const part = await fetchPackage(r, name, dl);
      let bundle: string;
      try {
        const into = writable("/Applications") ? "/Applications" : path.join(os.homedir(), "Applications");
        bundle = (await runOut("/bin/sh", ["-c", MAC_APP_INTO_SH, "sh", part, shaInNotes(r.notes, name)!, into])).trim().split("\n").pop()!;
      } finally {
        rmSync(part, { force: true });
      }
      const link = user ? path.join(os.homedir(), ".local", "bin", o.id) : `/usr/local/bin/${o.id}`;
      // the application opened, then the old folder removed (/opt: macOS asks for the password)
      const cleanup = user
        ? '/bin/sh -c "$UN" sh "$p" "$l"'
        : `/usr/bin/osascript -e 'on run argv' -e 'do shell script "/bin/sh -c " & quoted form of (item 1 of argv) & " sh " & quoted form of (item 2 of argv) & " " & quoted form of (item 3 of argv) with administrator privileges' -e 'end run' "$UN" "$p" "$l"`;
      restart = () => {
        spawn("/bin/sh", ["-c", `b=$1 p=$2 l=$3; shift 3; /usr/bin/open -n "$b" --args "$@"; /bin/sleep 2; ${cleanup}`, "sh", bundle, prefix, link, ...args], {
          detached: true,
          stdio: "ignore",
          env: { ...process.env, UN: MAC_UNINSTALL_SH },
        }).unref();
        o.stop();
      };
    } else if (kind === "mac") {
      const prefix = path.resolve(o.root, "..", "..");
      const part = await fetchPackage(r, name, dl);
      if (!prefix.startsWith(path.join(os.homedir(), ".local"))) {
        // /opt: as root, from root's copy of the package (MAC_ROOT_SH); macOS asks for the password
        try {
          await asAdmin(MAC_ROOT_SH, part, shaInNotes(r.notes, name)!);
        } finally {
          rmSync(part, { force: true });
        }
        restart = () => {
          spawn(path.join(prefix, "bin", o.id), args, { detached: true, stdio: "ignore" }).unref();
          o.stop();
        };
        progress = { ...progress!, ready: true };
        return;
      }
      // ~/.local: the user's own, no other user's rights
      const unpacked = path.join(dl, "unpacked");
      rmSync(unpacked, { recursive: true, force: true });
      mkdirSync(unpacked, { recursive: true });
      try {
        await run("tar", ["-xzf", part, "-C", unpacked]);
      } finally {
        rmSync(part, { force: true });
      }
      const inner = readdirSync(unpacked).find((f) => existsSync(path.join(unpacked, f, "install.sh")));
      if (!inner) throw new Error("the package has no install.sh");
      const install = path.join(unpacked, inner, "install.sh");
      await run(install, ["--user"]);
      rmSync(unpacked, { recursive: true, force: true });
      restart = () => {
        spawn(path.join(prefix, "bin", o.id), args, { detached: true, stdio: "ignore" }).unref();
        o.stop();
      };
    } else if (kind === "macapp") {
      const bundle = appBundle(o.id, o.root)!;
      const part = await fetchPackage(r, name, dl);
      const sha = shaInNotes(r.notes, name)!;
      try {
        // dragged into Applications by an administrator (or anywhere of the user's): no password
        if (writable(path.dirname(bundle)) && writable(bundle)) await run("/bin/sh", ["-c", MAC_APP_SH, "sh", part, sha, bundle, ""]);
        else await asAdmin(MAC_APP_SH, part, sha, bundle, `${process.getuid?.()}:${process.getgid?.()}`);
      } finally {
        rmSync(part, { force: true });
      }
      // a new instance of the application (-n: this one is still running), on the same files
      restart = () => {
        spawn("/usr/bin/open", ["-n", bundle, ...(args.length ? ["--args", ...args] : [])], { detached: true, stdio: "ignore" }).unref();
        o.stop();
      };
    } else throw new Error("installed otherwise (a checkout, a zip): update it as it was installed");
    progress = { ...progress!, ready: true };
  };

  app.get("/api/upgrade", async () => state());
  // the page asks again (⋯ > Look for a new version): GitHub at once
  app.post("/api/upgrade/look", async () => {
    await look(true);
    return state();
  });
  app.post("/api/upgrade/start", async (_req, reply) => {
    if (progress && !progress.error && !progress.ready) return state(); // under way
    if (!state().installable) return reply.code(409).send({ error: "nothing to install" });
    progress = { done: 0, total: 0 };
    upgrade().catch((e) => (progress = { ...(progress ?? { done: 0, total: 0 }), error: (e as Error).message }));
    return state();
  });
  app.post("/api/upgrade/restart", async (_req, reply) => {
    if (!restart) return reply.code(409).send({ error: "no new version installed" });
    // a moment for the answer to reach the page; once (every open page asks on Windows)
    const go = restart;
    restart = () => {};
    try {
      launch?.();
    } catch (e) {
      restart = go; // the page may ask again
      return reply.code(500).send({ error: `the upgrade could not be started: ${(e as Error).message}` });
    }
    launch = undefined;
    setTimeout(go, 300);
    return { ok: true };
  });
  app.post<{ Body: { check?: boolean; skip?: string | null } }>("/api/upgrade/settings", async (req) => {
    const b = req.body ?? {};
    save({ ...(typeof b.check === "boolean" ? { check: b.check } : {}), ...(b.skip !== undefined ? { skip: b.skip ?? undefined } : {}) });
    if (b.check) await look(true);
    return state();
  });

  return {
    /** force: Help › About's Check for updates, GitHub at once */
    latest: async (force = false) => {
      // Help › About asked: GitHub once, even with the checks off (the web's answer believed a while)
      await look(force || !at, force);
      if (!rel) return undefined;
      const s = state();
      return { tag: rel.tag, version: rel.tag.replace(/^v/, ""), url: rel.url, notes: rel.notes, installable: s.installable };
    },
  };
}
