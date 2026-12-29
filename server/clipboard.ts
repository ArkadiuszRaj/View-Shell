// The clipboard for a page shown by a program's macOS app (View-Shell tools/macapp/launcher.c). Its
// window, WKWebView, does not let a script read the clipboard (navigator.clipboard.readText is
// refused; only ⌘V, the system's own, pastes), so a Paste of a menu asks the server, which runs on
// the same computer. In a browser the page asks the browser. Shared by the View programs.

import { execFile } from "node:child_process";

type Env = NodeJS.ProcessEnv;
export type Read = (cmd: string, env: Env) => Promise<string>;

const read: Read = (cmd, env) =>
  new Promise((resolve, reject) => execFile(cmd, [], { env, encoding: "utf8", timeout: 5000, maxBuffer: 64 * 1024 * 1024 }, (e, out) => (e ? reject(e) : resolve(out))));

/** the page is in the window of the macOS app: its Paste is to ask the server */
export const pastesHere = (env: Env = process.env, platform: string = process.platform): boolean => platform === "darwin" && Number(env.VIEW_LAUNCHER_PID) > 1;

/** the text of the clipboard ("" when it holds something else) */
export const readClipboard = (run: Read = read, env: Env = process.env): Promise<string> =>
  // an app opened by the Finder has no language set, and pbpaste would then give Mac Roman, not UTF-8
  run("/usr/bin/pbpaste", { ...env, LC_ALL: "en_US.UTF-8" });
