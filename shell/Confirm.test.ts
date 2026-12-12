// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// shell/Confirm.tsx: the questions in both languages, the window's markup
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CONFIRM_TEXTS, Confirm, type ConfirmQuestion, confirmLang, overwriteQuestion, unsavedQuestion } from "./Confirm";

const ids = (q: ConfirmQuestion) => q.buttons.map((b) => b.id);
const html = (q: ConfirmQuestion) => renderToStaticMarkup(createElement(Confirm, { q, onAnswer: () => {} }));

describe("a question", () => {
  it("the language given, else English", () => {
    expect(confirmLang("pl")).toBe("pl");
    expect(confirmLang("pl-PL")).toBe("pl");
    expect(confirmLang("de")).toBe("en");
  });
  it("unsaved: Cancel, Don't save, Save; Save the primary one, Escape is Cancel", () => {
    const q = unsavedQuestion({ name: "Song", lang: "en" });
    expect(ids(q)).toEqual(["cancel", "discard", "save"]);
    expect(q.cancel).toBe("cancel");
    expect(q.buttons.find((b) => b.primary)?.id).toBe("save");
    expect(q.buttons.find((b) => b.id === "discard")?.danger).toBe(true);
    expect(q.title).toBe("Save the changes to “Song”?");
    expect(q.text).toBe(CONFIRM_TEXTS.en.unsavedText);
  });
  it("unsaved in Polish, without a name, with a text of the program's own", () => {
    const q = unsavedQuestion({ lang: "pl", text: "Ustawienia zdjęcia nie są zapisane." });
    expect(q.title).toBe("Zapisać zmiany?");
    expect(q.text).toBe("Ustawienia zdjęcia nie są zapisane.");
    expect(q.buttons.map((b) => b.label)).toEqual(["Anuluj", "Nie zapisuj", "Zapisz"]);
    expect(unsavedQuestion({ name: "a.syx", lang: "pl" }).title).toBe("Zapisać zmiany w „a.syx”?");
  });
  it("unsaved that cannot be saved: no Save, the reason said", () => {
    const q = unsavedQuestion({ lang: "en", readOnly: "the catalog is open in Lightroom." });
    expect(ids(q)).toEqual(["cancel", "discard"]);
    expect(q.text).toMatch(/cannot be saved: the catalog is open in Lightroom\.$/);
  });
  it("overwrite: Cancel, Replace", () => {
    const q = overwriteQuestion({ name: "a.syx", lang: "pl" });
    expect(ids(q)).toEqual(["cancel", "replace"]);
    expect(q.title).toBe("„a.syx” już jest. Zastąpić?");
    expect(overwriteQuestion({ name: "a.syx", lang: "en" }).buttons.map((b) => b.label)).toEqual(["Cancel", "Replace"]);
  });
  it("every text in both languages", () => {
    expect(Object.keys(CONFIRM_TEXTS.pl).sort()).toEqual(Object.keys(CONFIRM_TEXTS.en).sort());
  });
});

describe("the window", () => {
  it("a modal alertdialog with its title, text and answers", () => {
    const s = html(unsavedQuestion({ name: "Song", lang: "en" }));
    expect(s).toContain('class="confirm-back"');
    expect(s).toContain('role="alertdialog"');
    expect(s).toContain('aria-modal="true"');
    expect(s).toContain('aria-labelledby="confirm-title"');
    expect(s).toContain('aria-describedby="confirm-text"');
    expect([...s.matchAll(/data-answer="([^"]+)"/g)].map((m) => m[1])).toEqual(["cancel", "discard", "save"]);
    expect(s).toMatch(/data-answer="save" class="confirm-primary"/);
    expect(s).toMatch(/data-answer="discard" class="confirm-danger"/);
    expect(s).toMatch(/data-answer="cancel">Cancel</);
  });
  it("without a text, nothing describes it", () => {
    const s = html({ title: "Go?", buttons: [{ id: "no", label: "No" }], cancel: "no" });
    expect(s).not.toContain("aria-describedby");
    expect(s).not.toContain("confirm-text");
  });
});
