// tools/chromium.mjs: the Chromium of the browser tests found without a variable
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { browsersDir, chromiumPath, newestInstalled } from "./chromium.mjs";

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

/** a browsers' folder with these executables (paths inside it) */
function cache(files: string[]): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), "chromium-"));
  dirs.push(dir);
  for (const f of files) {
    mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    writeFileSync(path.join(dir, f), "");
  }
  return dir;
}

const shell = (rev: number) => `chromium_headless_shell-${rev}/chrome-headless-shell-linux64/chrome-headless-shell`;
const full = (rev: number) => `chromium-${rev}/chrome-linux64/chrome`;

describe("the variables", () => {
  test("VIEW_CHROMIUM first, then the program's own in their order, then START_VIEW_CHROMIUM and CHROME", () => {
    const env = { VIEW_CHROMIUM: "/v", APP_CHROMIUM: "/a", CHROMIUM: "/c", START_VIEW_CHROMIUM: "/s", CHROME: "/g" };
    const o = { expected: null, env };
    expect(chromiumPath(["APP_CHROMIUM", "CHROMIUM"], o)).toBe("/v");
    expect(chromiumPath(["APP_CHROMIUM", "CHROMIUM"], { ...o, env: { ...env, VIEW_CHROMIUM: "" } })).toBe("/a");
    expect(chromiumPath(["APP_CHROMIUM", "CHROMIUM"], { ...o, env: { CHROMIUM: "/c", START_VIEW_CHROMIUM: "/s" } })).toBe("/c");
    expect(chromiumPath([], { ...o, env: { START_VIEW_CHROMIUM: "/s", CHROME: "/g" } })).toBe("/s");
    expect(chromiumPath(undefined, { ...o, env: { CHROME: "/g" } })).toBe("/g");
  });
});

describe("without a variable", () => {
  test("Playwright decides when what it expects is installed", () => {
    const dir = cache([shell(1234), full(1234), shell(1248)]);
    const expected = [path.join(dir, full(1234)), path.join(dir, shell(1234))];
    expect(chromiumPath([], { env: { PLAYWRIGHT_BROWSERS_PATH: dir }, platform: "linux", expected })).toBeUndefined();
  });

  test("the newest headless shell when the expected revision is missing", () => {
    const dir = cache([shell(1100), shell(1248), full(1300), "chromium_headless_shell-999x/x", "chromium-1248/INSTALLATION_COMPLETE"]);
    const expected = [path.join(dir, full(1234)), path.join(dir, shell(1234))];
    const env = { PLAYWRIGHT_BROWSERS_PATH: dir };
    expect(chromiumPath([], { env, platform: "linux", expected })).toBe(path.join(dir, shell(1248)));
    // numerically: 1248 above 999
    expect(newestInstalled(cache([shell(999), shell(1248)]), { platform: "linux" })).toMatch(/chromium_headless_shell-1248/);
  });

  test("Chromium when there is no headless shell; half of the expected pair is not enough", () => {
    const dir = cache([full(1234), full(1248), "chromium-1300/empty/file"]);
    const expected = [path.join(dir, full(1234)), path.join(dir, shell(1234))];
    expect(chromiumPath([], { env: { PLAYWRIGHT_BROWSERS_PATH: dir }, platform: "linux", expected })).toBe(path.join(dir, full(1248)));
  });

  test("nothing installed, no folder: undefined", () => {
    expect(chromiumPath([], { env: { PLAYWRIGHT_BROWSERS_PATH: cache([]) }, platform: "linux", expected: null })).toBeUndefined();
    expect(chromiumPath([], { env: { PLAYWRIGHT_BROWSERS_PATH: "/no/such/folder" }, platform: "linux", expected: null })).toBeUndefined();
  });

  test("the executables of macOS and Windows", () => {
    const mac = cache(["chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell"]);
    expect(newestInstalled(mac, { platform: "darwin", arch: "arm64" })).toBe(path.join(mac, "chromium_headless_shell-1248/chrome-headless-shell-mac-arm64/chrome-headless-shell"));
    const macFull = cache(["chromium-1248/chrome-mac-x64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"]);
    expect(newestInstalled(macFull, { platform: "darwin", arch: "x64" })).toMatch(/Google Chrome for Testing$/);
    const win = cache(["chromium_headless_shell-1248/chrome-headless-shell-win64/chrome-headless-shell.exe", "chromium-1249/chrome-win64/chrome.exe"]);
    expect(newestInstalled(win, { platform: "win32" })).toMatch(/chrome-headless-shell\.exe$/);
    expect(newestInstalled(cache(["chromium-1249/chrome-win64/chrome.exe"]), { platform: "win32" })).toMatch(/chrome\.exe$/);
    // a Linux layout is not taken on Windows
    expect(newestInstalled(cache([shell(1248)]), { platform: "win32" })).toBeUndefined();
  });
});

describe("the folder of the browsers", () => {
  test("PLAYWRIGHT_BROWSERS_PATH, else the platform's cache", () => {
    expect(browsersDir({ env: { PLAYWRIGHT_BROWSERS_PATH: "/b" }, platform: "linux", home: "/h" })).toBe("/b");
    expect(browsersDir({ env: {}, platform: "linux", home: "/h" })).toBe(path.join("/h", ".cache", "ms-playwright"));
    expect(browsersDir({ env: { XDG_CACHE_HOME: "/x" }, platform: "linux", home: "/h" })).toBe(path.join("/x", "ms-playwright"));
    expect(browsersDir({ env: {}, platform: "darwin", home: "/h" })).toBe(path.join("/h", "Library", "Caches", "ms-playwright"));
    expect(browsersDir({ env: { LOCALAPPDATA: "/l" }, platform: "win32", home: "/h" })).toBe(path.join("/l", "ms-playwright"));
    expect(browsersDir({ env: {}, platform: "win32", home: "/h" })).toBe(path.join("/h", "AppData", "Local", "ms-playwright"));
  });
});
