import { expect, it } from "vitest";
import { programCandidates } from "./program";

it("looks for a program where each system has it", () => {
  const at = (platform: NodeJS.Platform, env: NodeJS.ProcessEnv, home: string) => programCandidates("term-view", "TERM View", platform, env, home);
  expect(at("linux", { PATH: "/usr/bin:/x" }, "/home/u")).toEqual(["/usr/bin/term-view", "/x/term-view", "/opt/term-view/bin/term-view", "/home/u/.local/opt/term-view/bin/term-view"]);
  expect(at("darwin", { PATH: "" }, "/Users/u")).toEqual(["/Applications/TERM View.app/Contents/MacOS/term-view", "/Users/u/Applications/TERM View.app/Contents/MacOS/term-view"]);
  expect(at("win32", { Path: "C:\\a;D:\\b c", LOCALAPPDATA: "C:\\L" }, "C:\\u")).toEqual(["C:\\a\\term-view.exe", "D:\\b c\\term-view.exe", "C:\\L\\Programs\\term-view\\term-view.exe"]);
});
