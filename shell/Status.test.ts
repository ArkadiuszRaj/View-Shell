// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The filter of a status bar's choice: words, ? and *, the heads with nothing under them gone.

import { describe, expect, it } from "vitest";
import { type StatusEntry, filterEntries, matchWords } from "./Status";

describe("the filter of a choice", () => {
  it("finds every word somewhere, case aside; ? is one character, * any", () => {
    expect(matchWords("h533 ret", "STM32H533RETx")).toBe(true);
    expect(matchWords("h533 g0", "STM32H533RETx")).toBe(false);
    expect(matchWords("G0*", "STM32G071RBTx")).toBe(true);
    expect(matchWords("H5?3", "STM32H533RETx")).toBe(true);
    expect(matchWords("H5?3", "STM32H5333")).toBe(true);
    expect(matchWords("a.b", "axb")).toBe(false);
    expect(matchWords("(x", "f(x)")).toBe(true);
    expect(matchWords("  ", "anything")).toBe(true);
  });
  it("keeps the actions and the heads with a choice under them", () => {
    const entries: StatusEntry[] = [
      { kind: "head", label: "G0" },
      { kind: "choice", value: "g071", label: "STM32G071RBTx" },
      { kind: "head", label: "H5" },
      { kind: "choice", value: "h533", label: "STM32H533RETx" },
      { kind: "choice", value: "h563", label: "x", text: "STM32H563ZITx" },
      { kind: "action", id: "part.add", label: "Add a variant…", run: () => {} },
    ];
    const kept = (f: string) => filterEntries(entries, f).map((e) => (e.kind === "choice" ? e.value : e.kind === "head" ? `#${e.label}` : e.id));
    expect(kept("")).toEqual(["#G0", "g071", "#H5", "h533", "h563", "part.add"]);
    expect(kept("h5")).toEqual(["#H5", "h533", "h563", "part.add"]);
    expect(kept("zit")).toEqual(["#H5", "h563", "part.add"]);
    expect(kept("nothing")).toEqual(["part.add"]);
  });
});
