// View-Shell/tools/chromium.mjs: the Chromium of a program's browser tests (README: "The browser
// of the browser tests"). In every program as src/view-shell/tools/chromium.mjs; not changed there.
//
//   import { chromiumPath } from "../src/view-shell/tools/chromium.mjs";
//   chromium.launch({ executablePath: chromiumPath(["FITS_VIEW_CHROMIUM"]) });
//
// In this order: VIEW_CHROMIUM (the family's), the program's own variables given, then
// START_VIEW_CHROMIUM and CHROME; else undefined when the browsers playwright-core expects are
// installed (Playwright decides); else the newest chromium_headless_shell-N, then chromium-N, of
// PLAYWRIGHT_BROWSERS_PATH or the platform's cache (~/.cache/ms-playwright on Linux,
// ~/Library/Caches/ms-playwright on macOS, %LOCALAPPDATA%\ms-playwright on Windows), so the
// tests run when playwright-core wants a revision that is not installed; else undefined.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";

/** the variables every program honours after its own */
export const FAMILY_VARS = ["START_VIEW_CHROMIUM", "CHROME"];

/** the executables inside a browser's folder, per platform: the headless shell's and Chromium's */
function executables(platform, arch) {
  if (platform === "win32") {
    return {
      shell: [["chrome-headless-shell-win64", "chrome-headless-shell.exe"], ["chrome-win", "headless_shell.exe"]],
      chromium: [["chrome-win64", "chrome.exe"], ["chrome-win", "chrome.exe"]],
    };
  }
  if (platform === "darwin") {
    const order = arch === "arm64" ? ["mac-arm64", "mac-x64"] : ["mac-x64", "mac-arm64"];
    const cft = ["Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"];
    return {
      shell: order.map((m) => [`chrome-headless-shell-${m}`, "chrome-headless-shell"]),
      chromium: [...order.map((m) => [`chrome-${m}`, ...cft]), ["chrome-mac", "Chromium.app", "Contents", "MacOS", "Chromium"]],
    };
  }
  return {
    shell: [["chrome-headless-shell-linux64", "chrome-headless-shell"], ["chrome-linux", "headless_shell"]],
    chromium: [["chrome-linux64", "chrome"], ["chrome-linux", "chrome"]],
  };
}

/** where Playwright keeps its browsers: PLAYWRIGHT_BROWSERS_PATH, else the platform's cache */
export function browsersDir(o = {}) {
  const env = o.env ?? process.env;
  const platform = o.platform ?? process.platform;
  const home = o.home ?? os.homedir();
  const given = env.PLAYWRIGHT_BROWSERS_PATH;
  if (given && given !== "0") return given;
  if (platform === "win32") return path.join(env.LOCALAPPDATA || path.join(home, "AppData", "Local"), "ms-playwright");
  if (platform === "darwin") return path.join(home, "Library", "Caches", "ms-playwright");
  return path.join(env.XDG_CACHE_HOME || path.join(home, ".cache"), "ms-playwright");
}

/** the newest installed headless shell, then Chromium, of `dir`; undefined when there is none */
export function newestInstalled(dir, o = {}) {
  const exes = executables(o.platform ?? process.platform, o.arch ?? process.arch);
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    return undefined;
  }
  for (const [prefix, inside] of [["chromium_headless_shell-", exes.shell], ["chromium-", exes.chromium]]) {
    const revs = names
      .filter((n) => n.startsWith(prefix) && /^\d+$/.test(n.slice(prefix.length)))
      .sort((a, b) => Number(b.slice(prefix.length)) - Number(a.slice(prefix.length)));
    for (const n of revs) {
      for (const parts of inside) {
        const exe = path.join(dir, n, ...parts);
        if (existsSync(exe)) return exe;
      }
    }
  }
  return undefined;
}

/**
 * the executables playwright-core of the program expects (its Chromium and its headless shell),
 * or null when there is no playwright-core to ask
 */
export function playwrightExpected(o = {}) {
  try {
    const require = createRequire(o.from ?? import.meta.url);
    const { chromium } = require("playwright-core");
    const full = chromium.executablePath();
    const browsers = JSON.parse(readFileSync(path.join(path.dirname(require.resolve("playwright-core/package.json")), "browsers.json"), "utf8")).browsers;
    const rev = browsers.find((b) => b.name === "chromium-headless-shell")?.revision;
    // chromium-N/… → chromium_headless_shell-REV/<the platform's first headless shell>
    const parts = full.split(/[\\/]/);
    const at = parts.findIndex((p) => /^chromium-\d+$/.test(p));
    if (!rev || at < 0) return [full];
    const dir = full.slice(0, full.length - parts.slice(at).join(path.sep).length);
    const shell = executables(process.platform, process.arch).shell[0];
    return [full, path.join(dir, `chromium_headless_shell-${rev}`, ...shell)];
  } catch {
    return null;
  }
}

/**
 * the Chromium for `chromium.launch({ executablePath })`: a variable's (VIEW_CHROMIUM, `appVars`,
 * START_VIEW_CHROMIUM, CHROME), undefined when playwright-core's own is installed, else the
 * newest installed; undefined when there is nothing to choose.
 * `o` is for the tests: env, platform, arch, home, expected (the executables Playwright wants).
 */
export function chromiumPath(appVars = [], o = {}) {
  const env = o.env ?? process.env;
  for (const v of ["VIEW_CHROMIUM", ...appVars, ...FAMILY_VARS]) {
    if (env[v]) return env[v];
  }
  const expected = o.expected !== undefined ? o.expected : playwrightExpected();
  if (expected && expected.length > 0 && expected.every((p) => existsSync(p))) return undefined;
  return newestInstalled(browsersDir(o), o);
}
