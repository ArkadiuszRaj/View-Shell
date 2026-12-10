// shell/About.tsx: the language, the texts, where GitHub's version stands
import { describe, expect, test } from "vitest";
import { ABOUT_TEXTS, aboutLang, aboutText, githubState } from "./About";

describe("Help › About", () => {
  test("the language given, else English", () => {
    expect(aboutLang("pl")).toBe("pl");
    expect(aboutLang("pl-PL")).toBe("pl");
    expect(aboutLang("en")).toBe("en");
    expect(aboutLang("de")).toBe("en");
  });

  test("a text missing in one language taken from the other", () => {
    expect(aboutText({ pl: {}, en: { description: "A viewer." } }, "pl")).toEqual({ description: "A viewer." });
    expect(aboutText({ pl: { description: "Przeglądarka." }, en: {} }, "pl")).toEqual({ description: "Przeglądarka." });
    expect(aboutText({ pl: {}, en: {} }, "en")).toEqual({ description: "" });
  });

  test("the license in two sentences, the family's freeware", () => {
    for (const l of ["pl", "en"] as const) expect(ABOUT_TEXTS[l].licenseShort.split(/(?<=\.)\s/)).toHaveLength(2);
    expect(ABOUT_TEXTS.en.licenseShort).toMatch(/^Freeware/);
  });

  test("GitHub's version against this one", () => {
    const l = (version: string, newer: boolean) => ({ tag: "v" + version, version, url: "", newer, installable: false, changes: [] });
    expect(githubState({ version: "1.6", latest: l("1.7", true) })).toBe("newer");
    expect(githubState({ version: "1.7", latest: l("1.7", false) })).toBe("current");
    expect(githubState({ version: "1.7+3.gabc1234", latest: l("1.7", false) })).toBe("current");
    expect(githubState({ version: "1.8", latest: l("1.7", false) })).toBe("older");
    expect(githubState({ version: "1.8" })).toBe("unknown");
  });

  test("the heading of the changes", () => {
    expect(ABOUT_TEXTS.pl.changes("v1.6", "v1.7")).toBe("Zmiany w 1.7 (od 1.6)");
    expect(ABOUT_TEXTS.en.changes("v1.6", null)).toBe("Changes since 1.6");
    expect(ABOUT_TEXTS.en.changes(null, null)).toBe("Changes");
  });
});
