// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The X server of this computer, for the windows of the programs of a host (X11 over SSH): the one
// of DISPLAY, XQuartz on a Mac, VcXsrv on Windows. It is started when the first program asks for it,
// not before. As OpenSSH does it, the host is given a cookie made up for the connection; the one of
// the X server never leaves this computer: it is put in place of the other in the first packet of
// each program, and a program without the made up one is refused.

import { type ChildProcess, execFile, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import type { Duplex } from "node:stream";

/** which X server there is: that of DISPLAY, or one that can be started */
export type XKind = "display" | "xquartz" | "vcxsrv";

const XQUARTZ = ["/opt/X11/bin/Xquartz", "/Applications/Utilities/XQuartz.app"];
const vcxsrv = () =>
  [process.env.ProgramFiles, process.env["ProgramFiles(x86)"], process.env.ProgramW6432]
    .filter((d): d is string => !!d)
    .map((d) => path.join(d, "VcXsrv", "vcxsrv.exe"))
    .find((f) => existsSync(f));

export interface XPlace {
  /** as xauth takes it */
  display: string;
  at: { path: string } | { host: string; port: number };
}
/** where an X server listens; that of XQuartz is the name of its socket whole, ":0" with it */
export function placeOf(display: string | undefined): XPlace | null {
  const m = /^(.*):(\d+)(?:\.\d+)?$/.exec(display ?? "");
  if (!display || !m) return null;
  if (m[1].startsWith("/")) return { display, at: { path: `${m[1]}:${m[2]}` } };
  if ((!m[1] || m[1] === "unix") && process.platform !== "win32") return { display, at: { path: `/tmp/.X11-unix/X${m[2]}` } };
  return { display, at: { host: m[1] || "127.0.0.1", port: 6000 + Number(m[2]) } };
}

export function xKind(): XKind | null {
  if (process.platform === "darwin" && XQUARTZ.some((f) => existsSync(f))) return "xquartz";
  if (placeOf(process.env.DISPLAY)) return "display";
  return process.platform === "win32" && vcxsrv() ? "vcxsrv" : null;
}

// ---------- the first packet of a program

const pad = (n: number) => (n + 3) & ~3;
export interface Setup {
  little: boolean;
  name: string;
  data: Buffer;
  /** what came after it */
  rest: Buffer;
}
/** the first packet of an X11 program; null: not whole yet. It throws when it is none */
export function readSetup(b: Buffer): Setup | null {
  if (b.length && b[0] !== 0x6c && b[0] !== 0x42) throw new Error("not an X11 program");
  if (b.length < 12) return null;
  const little = b[0] === 0x6c;
  const u16 = (at: number) => (little ? b.readUInt16LE(at) : b.readUInt16BE(at));
  const [n, d] = [u16(6), u16(8)];
  const end = 12 + pad(n) + pad(d);
  if (end > 4096) throw new Error("not an X11 program");
  if (b.length < end) return null;
  const at = 12 + pad(n);
  return { little, name: b.toString("latin1", 12, 12 + n), data: b.subarray(at, at + d), rest: b.subarray(end) };
}
const COOKIE = "MIT-MAGIC-COOKIE-1";
/** the same packet with another cookie, or with none */
export function writeSetup(little: boolean, cookie?: string): Buffer {
  const name = cookie ? COOKIE : "";
  const data = Buffer.from(cookie ?? "", "hex");
  const b = Buffer.alloc(12 + pad(name.length) + pad(data.length));
  const u16 = (v: number, at: number) => (little ? b.writeUInt16LE(v, at) : b.writeUInt16BE(v, at));
  b[0] = little ? 0x6c : 0x42;
  u16(11, 2);
  u16(name.length, 6);
  u16(data.length, 8);
  b.write(name, 12, "latin1");
  data.copy(b, 12 + pad(name.length));
  return b;
}

/** the cookies of `xauth list`, those of this display first */
export function cookiesOf(list: string, display: string): string[] {
  const n = /:(\d+)(?:\.\d+)?$/.exec(display)?.[1];
  const all = list.split("\n").flatMap((l) => {
    const m = /^(\S+)\s+MIT-MAGIC-COOKIE-1\s+([0-9a-f]+)\s*$/i.exec(l.trim());
    return m ? [{ own: m[1].endsWith(`:${n}`), cookie: m[2].toLowerCase() }] : [];
  });
  return [...new Set([...all.filter((c) => c.own), ...all.filter((c) => !c.own)].map((c) => c.cookie))];
}
/** a file of cookies with one, for display `n` of any address */
export function authFile(n: number, cookie: string): Buffer {
  const part = (b: Buffer) => Buffer.concat([Buffer.from([b.length >> 8, b.length & 255]), b]);
  return Buffer.concat([Buffer.from([0xff, 0xff]), part(Buffer.alloc(0)), part(Buffer.from(String(n))), part(Buffer.from(COOKIE)), part(Buffer.from(cookie, "hex"))]);
}

const run = (cmd: string, args: string[]) => new Promise<string>((resolve) => execFile(cmd, args, { encoding: "utf8", timeout: 5000 }, (_e, out) => resolve(out ?? "")));
async function cookies(display: string): Promise<string[]> {
  const xauth = existsSync("/opt/X11/bin/xauth") ? "/opt/X11/bin/xauth" : "xauth";
  const own = cookiesOf(await run(xauth, ["list", display]), display);
  const all = cookiesOf(await run(xauth, ["list"]), display);
  return [...new Set([...own, ...all])].slice(0, 8);
}

// ---------- the way to it

function open(p: XPlace): Promise<net.Socket> {
  return new Promise((resolve, reject) => {
    const s = "path" in p.at ? net.connect(p.at.path) : net.connect(p.at.port, p.at.host);
    s.once("connect", () => (s.off("error", reject), resolve(s)));
    s.once("error", reject);
  });
}
/** a connection the X server takes with this cookie; its answer is still to be read. null: refused */
async function enter(p: XPlace, little: boolean, cookie: string | undefined, ms: number): Promise<net.Socket | null> {
  const s = await open(p);
  s.write(writeSetup(little, cookie));
  const first = await new Promise<Buffer | null>((resolve) => {
    const done = (b: Buffer | null) => {
      clearTimeout(late);
      s.off("data", done);
      s.off("close", none);
      s.off("error", none);
      resolve(b);
    };
    const none = () => done(null);
    const late = setTimeout(none, ms);
    s.once("data", done);
    s.once("close", none);
    s.once("error", none);
  });
  // 1: let in; 0: refused, with the reason; 2: asked for more
  if (first?.[0] !== 1) {
    s.on("error", () => {});
    s.destroy();
    return null;
  }
  s.pause();
  s.unshift(first);
  return s;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** the sockets of XQuartz: a connection to one starts it (launchd) */
async function quartz(): Promise<XPlace[]> {
  const names = [process.env.DISPLAY, (await run("launchctl", ["getenv", "DISPLAY"])).trim(), existsSync("/tmp/.X11-unix/X0") ? ":0" : undefined];
  try {
    for (const d of readdirSync("/private/tmp"))
      if (d.startsWith("com.apple.launchd.")) {
        const f = `/private/tmp/${d}/org.xquartz:0`;
        if (existsSync(f) && statSync(f).uid === os.userInfo().uid) names.push(f);
      }
  } catch {
    // none there
  }
  return [...new Set(names)].map(placeOf).filter((p): p is XPlace => !!p);
}

let own: { child: ChildProcess; place: XPlace; cookie: string; dir: string } | null = null;
let starting: Promise<void> | null = null;
/** VcXsrv, each program in a window of its own, for those with its cookie alone; it ends with this program */
async function startVcxsrv(): Promise<void> {
  const exe = vcxsrv();
  if (!exe) return;
  let n = 0;
  // a display another X server has is left to it
  for (; n < 20; n++) {
    const s = await open({ display: "", at: { host: "127.0.0.1", port: 6000 + n } }).catch(() => null);
    if (!s) break;
    s.destroy();
  }
  const cookie = randomBytes(16).toString("hex");
  const dir = mkdtempSync(path.join(os.tmpdir(), "view-x11-"));
  const file = path.join(dir, "auth");
  writeFileSync(file, authFile(n, cookie), { mode: 0o600 });
  const child = spawn(exe, [`:${n}`, "-multiwindow", "-clipboard", "-wgl", "-auth", file], { stdio: "ignore" });
  const mine = { child, place: placeOf(`127.0.0.1:${n}`)!, cookie, dir };
  own = mine;
  const gone = () => {
    if (own === mine) own = null;
    rmSync(dir, { recursive: true, force: true });
  };
  child.once("error", gone);
  child.once("exit", gone);
  process.once("exit", endX);
}
/** the X server this program started ends */
function endX(): void {
  const x = own;
  own = null;
  if (!x) return;
  x.child.kill();
  rmSync(x.dir, { recursive: true, force: true });
}

/** a connection to the X server of this computer, started when it does not run */
async function toX(little: boolean): Promise<net.Socket> {
  const kind = xKind();
  if (!kind) throw new Error("no X server on this computer");
  const until = Date.now() + 40_000;
  let asked = false;
  let why = "";
  do {
    const places = own ? [own.place] : kind === "xquartz" ? await quartz() : [placeOf(process.env.DISPLAY)].filter((p): p is XPlace => !!p);
    for (const p of places) {
      try {
        // the cookies are read again each time: XQuartz makes a new one at each start
        const tries = own ? [own.cookie] : [...(await cookies(p.display)), undefined];
        for (const c of tries) {
          const s = await enter(p, little, c, Math.max(1000, Math.min(20_000, until - Date.now())));
          if (s) return s;
        }
        why = `the X server ${p.display} refuses`;
      } catch (e) {
        why = `the X server ${p.display}: ${(e as Error).message}`;
      }
    }
    if (kind === "display" && !own && !vcxsrv()) break;
    if (!asked) {
      asked = true;
      if (kind !== "xquartz") await (starting ??= startVcxsrv().finally(() => (starting = null)));
      // installed, and the user not logged in anew since: launchd has no socket for it yet
      else if (!places.length || /ENOENT|ECONNREFUSED/.test(why)) await run("open", ["-g", "-a", "XQuartz"]);
    }
    await wait(400);
  } while (Date.now() < until);
  throw new Error(why || "the X server did not start");
}

/** a program of the host (`ch`, an X11 channel) and the X server of this computer brought together */
export async function carryX11(ch: Duplex, cookie: string, to: (little: boolean) => Promise<net.Socket> = toX): Promise<void> {
  let s: net.Socket | undefined;
  let closed = false;
  ch.on("error", () => ch.destroy());
  ch.on("close", () => ((closed = true), s?.destroy()));
  try {
    const setup = await new Promise<Setup>((resolve, reject) => {
      let got: Buffer = Buffer.alloc(0);
      const late = setTimeout(() => done(new Error("the program said nothing")), 30_000);
      const done = (x: Setup | Error) => {
        clearTimeout(late);
        ch.off("data", data);
        ch.pause();
        if (x instanceof Error) reject(x);
        else resolve(x);
      };
      const data = (b: Buffer) => {
        got = Buffer.concat([got, b]);
        try {
          const x = readSetup(got);
          if (x) done(x);
        } catch (e) {
          done(e as Error);
        }
      };
      ch.on("data", data);
      ch.once("close", () => done(new Error("closed")));
    });
    if (setup.name !== COOKIE || setup.data.toString("hex") !== cookie) throw new Error("a program without the cookie of this connection");
    s = await to(setup.little);
    if (closed) return void s.destroy();
    s.setNoDelay(true);
    s.on("error", () => s!.destroy());
    s.on("close", () => ch.end());
    if (setup.rest.length) s.write(setup.rest);
    s.pipe(ch);
    ch.pipe(s);
  } catch (e) {
    if (!closed) console.error(`X11: ${(e as Error).message}`);
    ch.end();
    ch.destroy();
  }
}
