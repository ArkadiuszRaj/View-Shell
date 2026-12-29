import { expect, it } from "vitest";
import { pastesHere, readClipboard } from "./clipboard.js";

it("the server gives the clipboard only to the window of the macOS app", () => {
  expect(pastesHere({ VIEW_LAUNCHER_PID: "812" }, "darwin")).toBe(true);
  expect(pastesHere({}, "darwin")).toBe(false);
  expect(pastesHere({ VIEW_LAUNCHER_PID: "812" }, "linux")).toBe(false);
  expect(pastesHere({ VIEW_LAUNCHER_PID: "812" }, "win32")).toBe(false);
});

it("the text is asked for in UTF-8, whatever the language the program was started with", async () => {
  const asked: [string, string | undefined][] = [];
  const text = await readClipboard(async (cmd, env) => (asked.push([cmd, env.LC_ALL]), "zażółć\n"), { LC_ALL: "C" });
  expect(text).toBe("zażółć\n");
  expect(asked).toEqual([["/usr/bin/pbpaste", "en_US.UTF-8"]]);
});
