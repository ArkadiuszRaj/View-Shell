// tools/about.mjs: the changes of a version as Help › About and the release notes list them
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { changeList, licenseSource, noEmail, onlySubmodule, ownLicense, readChangeWords, shorten, trivial, withWords, wordsFor } from "./about.mjs";

describe("the list of changes", () => {
  test("the first clause of a subject", () => {
    expect(shorten("The window on shell 2.2: the handle off the controls; the rest")).toBe("The window on shell 2.2: the handle off the controls");
    expect(shorten("Short one")).toBe("Short one");
  });

  test("a long subject cut at a clause, about 100 characters at most", () => {
    const s = shorten("No stale star fit, no blank pixel counted, the tables' scaling applied: the star of the profile fitted again from where the drag started on every plane");
    expect(s).toBe("No stale star fit, no blank pixel counted, the tables' scaling applied");
    const commas = shorten("one thing done here, " + "another thing done there, ".repeat(6) + "and the last");
    expect(commas.length).toBeLessThanOrEqual(100);
    expect(commas.endsWith(",")).toBe(false);
    const words = shorten("word ".repeat(40));
    expect(words.length).toBeLessThanOrEqual(100);
    expect(words.endsWith("…")).toBe(true);
  });

  test("no bracket left open by the cut", () => {
    const s = shorten("The manual as PDFs for every program of the family to read and print (the tool of View-Shell, its cover, its contents, its figures and bookmarks)");
    expect(s).toBe("The manual as PDFs for every program of the family to read and print");
  });

  test("merges, bumps, typos, screenshots and CI left out", () => {
    for (const s of ["Merge branch 'main'", "bump version", "Typo", "fix typo in README", "Screenshots of the manual", "CI: the submodule", "ci: cache", "1.6", "WIP"]) expect(trivial(s), s).toBe(true);
    expect(trivial("Circles drawn as arcs")).toBe(false);
    expect(trivial("Screenshot tool rewritten".replace("Screenshot", "The screenshot"))).toBe(false);
  });

  test("the moves of the submodule left out, the rest kept", () => {
    expect(trivial("View-Shell moved to 6d34ba4: the manual's PDF check samples the words")).toBe(true);
    expect(trivial("src/view-shell moved to 8fd1e1e")).toBe(true);
    expect(trivial("Help › About from View-Shell (src/view-shell moved to it): the shared window")).toBe(false);
    expect(changeList(["View-Shell moved to 6d34ba4: x", "Circles drawn as arcs"])).toEqual(["Circles drawn as arcs"]);
    expect(onlySubmodule(["src/view-shell"])).toBe(true);
    expect(onlySubmodule(["src/view-shell", ""])).toBe(true);
    expect(onlySubmodule(["src/view-shell", "package.json"])).toBe(false);
    expect(onlySubmodule([])).toBe(false);
  });

  test("no e-mail address", () => {
    expect(noEmail("Author a.b@example.org fixed it")).toBe("Author fixed it");
    expect(shorten("Credits to Someone <someone@example.com>, thanks")).toBe("Credits to Someone, thanks");
  });

  test("the repeated once, at most 40", () => {
    expect(changeList(["A thing", "a thing", "Merge pull request #1", "", "Another"])).toEqual(["A thing", "Another"]);
    expect(changeList(Array.from({ length: 60 }, (_, i) => `change ${i}`))).toHaveLength(40);
  });
});

describe("the license beside about.json", () => {
  const root = () => mkdtempSync(path.join(os.tmpdir(), "about-lic-"));

  test("the family's freeware: View-Shell's LICENSE.txt", () => {
    expect(ownLicense({})).toBeUndefined();
    expect(ownLicense({ license: "freeware" })).toBeUndefined();
    const r = root();
    writeFileSync(path.join(r, "LICENSE"), "mine");
    expect(licenseSource(r, {})).toBe(path.resolve(__dirname, "..", "LICENSE.txt"));
  });

  test("a license of its own: the program's LICENSE, never the freeware text in its place", () => {
    expect(ownLicense({ license: "GPL-3.0-only" })).toBe("GPL-3.0-only");
    const r = root();
    expect(licenseSource(r, { license: "GPL-3.0-only" })).toBeUndefined();
    writeFileSync(path.join(r, "LICENSE"), "GNU GENERAL PUBLIC LICENSE");
    expect(licenseSource(r, { license: "GPL-3.0-only" })).toBe(path.join(r, "LICENSE"));
  });
});

describe("the program's words for its changes (docs/changes-pl.json)", () => {
  const words = { "A-9 (manual tests": "Jeden wielokropek w menu", "A-9 (manual tests 2026-12-19): Edit": "Edycja: jeden wielokropek", "Packages built in RAM": "" };
  test("the longest start gives the Polish words; one not named is as it is", () => {
    expect(wordsFor("A-9 (manual tests 2026-12-19): Edit › Add decoration", words)).toBe("Edycja: jeden wielokropek");
    expect(wordsFor("A-9 (manual tests 2026-12-18): Menu", words)).toBe("Jeden wielokropek w menu");
    expect(wordsFor("B-1 something", words)).toBeUndefined();
  });
  test("a change left out of every list; pl beside items only when any is named", () => {
    expect(withWords(["A-9 (manual tests 2026-12-19): Edit", "Packages built in RAM, one heavy build at a time", "B-1 other"], words))
      .toEqual({ items: ["A-9 (manual tests 2026-12-19): Edit", "B-1 other"], pl: ["Edycja: jeden wielokropek", "B-1 other"] });
    expect(withWords(["B-1 other"], words)).toEqual({ items: ["B-1 other"] });
    expect(withWords(["B-1 other"], {})).toEqual({ items: ["B-1 other"] });
  });
  test("read from the program's docs, nothing without it or when broken", () => {
    const r = mkdtempSync(path.join(os.tmpdir(), "words-"));
    expect(readChangeWords(r)).toEqual({});
    mkdirSync(path.join(r, "docs"));
    writeFileSync(path.join(r, "docs", "changes-pl.json"), JSON.stringify(words));
    expect(readChangeWords(r)).toEqual(words);
    writeFileSync(path.join(r, "docs", "changes-pl.json"), "[1]");
    expect(readChangeWords(r)).toEqual({});
  });
});
