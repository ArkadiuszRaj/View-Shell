// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The keys of the registry: the combination of a key event, the names the menus show, aliases,
// fields of text, greyed commands, an open menu or window, and rule 1 with them.

import { afterEach, describe, expect, it, vi } from "vitest";
import { type Command, WINDOW_OPEN, bindShortcuts, buildMenus, checkRegistry, comboOf, controlKeeps, keyLabel, keysOf, passesField, shortcutOf } from "./commands";

/** a target as the handlers read it: a tag, an input's type, what it is inside */
const el = (tagName = "DIV", more: { type?: string; inside?: string[]; editable?: boolean } = {}) =>
  ({ tagName, type: more.type ?? "", isContentEditable: !!more.editable, closest: (s: string) => (more.inside?.some((x) => s.includes(x)) ? {} : null) }) as unknown as HTMLElement;

const ev = (key: string, more: Partial<KeyboardEvent> & { target?: HTMLElement } = {}) =>
  ({ key, code: "", ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, target: el(), preventDefault: vi.fn(), stopPropagation: vi.fn(), ...more }) as unknown as KeyboardEvent;

/** the page's document: whether a menu or a window is open */
function page(open: string | null = null) {
  (globalThis as { document?: unknown }).document = { querySelector: (s: string) => (open && s.includes(open) ? {} : null) };
}
afterEach(() => {
  delete (globalThis as { document?: unknown }).document;
  delete (globalThis as { window?: unknown }).window;
});

describe("the combination of a key", () => {
  it("keeps Shift with a letter under Ctrl or Alt, not with a sign it makes", () => {
    expect(comboOf(ev("z", { ctrlKey: true }))).toBe("Ctrl+Z");
    expect(comboOf(ev("Z", { ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+Z");
    expect(comboOf(ev("S", { metaKey: true, shiftKey: true }))).toBe("Ctrl+Shift+S");
    expect(comboOf(ev("N", { altKey: true, shiftKey: true }))).toBe("Alt+Shift+N");
    expect(comboOf(ev("A", { shiftKey: true }))).toBe("Shift+A");
    expect(comboOf(ev("+", { shiftKey: true }))).toBe("+");
    expect(comboOf(ev("+", { ctrlKey: true, shiftKey: true }))).toBe("Ctrl++");
    expect(comboOf(ev("?", { shiftKey: true }))).toBe("?");
    expect(comboOf(ev("Tab", { shiftKey: true }))).toBe("Shift+Tab");
    expect(comboOf(ev("F3", { shiftKey: true }))).toBe("Shift+F3");
  });
  it("names the keys as the menus do", () => {
    expect(comboOf(ev("ArrowLeft"))).toBe("←");
    expect(comboOf(ev("ArrowRight", { altKey: true }))).toBe("Alt+→");
    expect(comboOf(ev("ArrowUp", { shiftKey: true }))).toBe("Shift+↑");
    expect(comboOf(ev(" "))).toBe("Space");
    expect(comboOf(ev("Escape"))).toBe("Esc");
    expect(comboOf(ev("PageDown"))).toBe("PageDown");
    expect(comboOf(ev("f"))).toBe("F");
    expect(comboOf(ev(undefined as unknown as string))).toBe("");
  });
  it("reads a digit and the backquote under Ctrl by the key's place", () => {
    expect(comboOf(ev("!", { code: "Digit1", ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+1");
    expect(comboOf(ev("&", { code: "Digit1", ctrlKey: true }))).toBe("Ctrl+1");
    expect(comboOf(ev("~", { code: "Backquote", ctrlKey: true, shiftKey: true }))).toBe("Ctrl+Shift+`");
    expect(comboOf(ev("`", { code: "Backquote", ctrlKey: true }))).toBe("Ctrl+`");
    expect(comboOf(ev("1", { code: "Digit1" }))).toBe("1");
  });
  it("keyLabel writes the registry's keys as the menus show them", () => {
    expect(keyLabel("Alt+ArrowLeft")).toBe("Alt+←");
    expect(keyLabel("Shift+ArrowUp")).toBe("Shift+↑");
    expect(keyLabel("Escape")).toBe("Esc");
    expect(keyLabel(" ")).toBe("Space");
    expect(keyLabel("shift+ctrl+z")).toBe("Ctrl+Shift+Z");
    expect(keyLabel("Ctrl++")).toBe("Ctrl++");
    expect(keyLabel("+")).toBe("+");
    expect(keyLabel("-")).toBe("-");
    expect(keyLabel("F1")).toBe("F1");
    expect(keyLabel(undefined)).toBeUndefined();
  });
  it("keyLabel writes a chord press by press", () => {
    expect(keyLabel("Ctrl+K Ctrl+ArrowLeft")).toBe("Ctrl+K Ctrl+←");
    expect(keyLabel("ctrl+k ctrl+s")).toBe("Ctrl+K Ctrl+S");
    expect(keyLabel("Ctrl+K  Escape")).toBe("Ctrl+K Esc");
    expect(keyLabel(" ")).toBe("Space");
    expect(keysOf({ id: "x", menu: "File/X", shortcut: "Ctrl+K Ctrl+Left", also: ["Ctrl+K ArrowLeft"], run: () => {} })).toEqual(["Ctrl+K Ctrl+←", "Ctrl+K ←"]);
  });
  it("lets through a field what no typing makes, not the field's own editing keys", () => {
    expect(passesField("Ctrl+S")).toBe(true);
    expect(passesField("Ctrl+F")).toBe(true);
    expect(passesField("F5")).toBe(true);
    expect(passesField("Shift+F5")).toBe(true);
    expect(passesField("Alt+←")).toBe(true);
    expect(passesField("Ctrl+C")).toBe(false);
    expect(passesField("Ctrl+Z")).toBe(false);
    expect(passesField("Ctrl+←")).toBe(false);
    expect(passesField("A")).toBe(false);
    expect(passesField("Delete")).toBe(false);
  });
});

describe("the command of a key", () => {
  const ran: string[] = [];
  let greyed = false;
  const cmds: Command[] = [
    { id: "edit.undo", menu: "Edit/Undo", shortcut: "Ctrl+Z", run: () => ran.push("undo") },
    { id: "edit.redo", menu: "Edit/Redo", shortcut: "Ctrl+Shift+Z", also: ["Ctrl+Y"], run: () => ran.push("redo") },
    { id: "edit.delete", menu: "Edit/Delete", shortcut: "Delete", also: ["Backspace"], run: () => ran.push("delete") },
    { id: "view.zoomIn", menu: "View/Zoom in", shortcut: "+", also: ["="], run: () => ran.push("zoom") },
    { id: "view.prev", menu: "View/Previous", shortcut: "ArrowLeft", run: () => ran.push("prev") },
    { id: "file.save", menu: "File/Save", shortcut: "Ctrl+S", run: () => ran.push("save") },
    { id: "file.refresh", menu: "File/Refresh", shortcut: "F5", enabled: () => (greyed ? "nothing open" : true), run: () => ran.push("refresh") },
    { id: "help.manual", menu: "Help/Manual", shortcut: "F1", also: ["?"], run: () => ran.push("manual") },
    { id: "view.grid", menu: "View/Grid", shortcut: "G", run: () => ran.push("grid") },
    { id: "view.play", menu: "View/Play", shortcut: "Space", run: () => ran.push("play") },
    { id: "view.first", menu: "View/First", shortcut: "Home", run: () => ran.push("first") },
    { id: "view.close", menu: "View/Close", shortcut: "Escape", run: () => ran.push("close") },
    { id: "file.saveAll", menu: "File/Save all", shortcut: "Ctrl+K Ctrl+S", run: () => ran.push("saveAll") },
  ];
  const id = (e: KeyboardEvent, opts = {}) => shortcutOf(e, cmds, opts)?.command.id;
  it("finds it by its key or one of `also`, the registry's names or the menus'", () => {
    page();
    expect(id(ev("z", { ctrlKey: true }))).toBe("edit.undo");
    expect(id(ev("Z", { ctrlKey: true, shiftKey: true }))).toBe("edit.redo");
    expect(id(ev("y", { ctrlKey: true }))).toBe("edit.redo");
    expect(id(ev("Backspace"))).toBe("edit.delete");
    expect(id(ev("="))).toBe("view.zoomIn");
    expect(id(ev("+", { shiftKey: true }))).toBe("view.zoomIn");
    expect(id(ev("?", { shiftKey: true }))).toBe("help.manual");
    expect(id(ev("ArrowLeft"))).toBe("view.prev");
    expect(id(ev("w", { ctrlKey: true }))).toBeUndefined();
  });
  it("in a field of text: Ctrl+S and F5 yes, a plain key and Ctrl+Z no; a check box is no field", () => {
    page();
    const field = el("INPUT", { type: "text" });
    expect(id(ev("s", { ctrlKey: true, target: field }))).toBe("file.save");
    expect(id(ev("F5", { target: field }))).toBe("file.refresh");
    expect(id(ev("Delete", { target: field }))).toBeUndefined();
    expect(id(ev("z", { ctrlKey: true, target: field }))).toBeUndefined();
    expect(id(ev("ArrowLeft", { target: el("TEXTAREA") }))).toBeUndefined();
    expect(id(ev("ArrowLeft", { target: el("DIV", { editable: true }) }))).toBeUndefined();
    expect(id(ev("Delete", { target: el("INPUT", { type: "checkbox" }) }))).toBe("edit.delete");
    expect(id(ev("ArrowLeft", { target: el("INPUT", { type: "radio" }) }))).toBe("view.prev");
    // a program's own rule for its fields
    expect(id(ev("Delete", { target: field }), { inFields: (c: string) => c === "Delete" })).toBe("edit.delete");
  });
  it("leaves a control its own plain keys, the others and Ctrl/Alt and the F keys to the commands", () => {
    page();
    const slider = el("INPUT", { type: "range" });
    expect(id(ev("ArrowLeft", { target: slider }))).toBeUndefined();
    expect(id(ev("Home", { target: slider }))).toBeUndefined();
    expect(controlKeeps(slider, "PageDown")).toBe(true);
    expect(id(ev("g", { target: slider }))).toBe("view.grid");
    expect(id(ev("s", { ctrlKey: true, target: slider }))).toBe("file.save");
    expect(id(ev("F1", { target: slider }))).toBe("help.manual");
    const select = el("SELECT");
    expect(id(ev("g", { target: select }))).toBeUndefined();
    expect(id(ev("ArrowLeft", { target: select }))).toBeUndefined();
    expect(id(ev(" ", { target: select }))).toBeUndefined();
    expect(id(ev("s", { ctrlKey: true, target: select }))).toBe("file.save");
    expect(id(ev("F5", { target: select }))).toBe("file.refresh");
    expect(id(ev("Delete", { target: select }))).toBe("edit.delete");
    expect(id(ev("Escape", { target: select }))).toBe("view.close");
    const box = el("INPUT", { type: "checkbox" });
    expect(id(ev(" ", { target: box }))).toBeUndefined();
    // a click on "Grid" and then G: the grid again
    expect(id(ev("g", { target: box }))).toBe("view.grid");
    expect(id(ev("Home", { target: box }))).toBe("view.first");
    expect(id(ev(" ", { target: el("INPUT", { type: "radio" }) }))).toBeUndefined();
    expect(id(ev("g", { target: el("INPUT", { type: "radio" }) }))).toBe("view.grid");
    expect(id(ev(" ", { target: el("BUTTON") }))).toBe("view.play");
  });
  it("a chord of the registry is no single key: Ctrl+S is still Save", () => {
    page();
    expect(id(ev("s", { ctrlKey: true }))).toBe("file.save");
    const only: Command[] = [{ id: "view.palette", menu: "View/Palette", shortcut: "Ctrl+K Ctrl+P", run: () => ran.push("palette") }];
    expect(shortcutOf(ev("p", { ctrlKey: true }), only)).toBeNull();
    expect(shortcutOf(ev("k", { ctrlKey: true }), only)).toBeNull();
  });
  it("steps aside for an open menu, a window, an element with its own keys, or the program's `aside`", () => {
    page("ul.menu");
    expect(id(ev("ArrowLeft"))).toBeUndefined();
    page("[role=dialog]");
    expect(id(ev("?"))).toBeUndefined();
    page("[role=alertdialog]");
    expect(id(ev("s", { ctrlKey: true }))).toBeUndefined();
    page("dialog[open]");
    expect(id(ev("s", { ctrlKey: true }))).toBeUndefined();
    page();
    expect(id(ev("ArrowLeft", { target: el("CANVAS", { inside: ["[data-own-keys]"] }) }))).toBeUndefined();
    expect(id(ev("ArrowLeft"), { aside: () => true })).toBeUndefined();
    page("ul.menu");
    expect(id(ev("F1"), { aside: () => false })).toBe("help.manual");
  });
  it("while aside, a command's F key is eaten, not run; other keys go on", () => {
    page("ul.menu");
    expect(shortcutOf(ev("F5"), cmds)).toMatchObject({ command: { id: "file.refresh" }, run: false });
    expect(shortcutOf(ev("F1"), cmds, { aside: () => true })).toMatchObject({ command: { id: "help.manual" }, run: false });
    expect(shortcutOf(ev("F7"), cmds)).toBeNull();
    expect(shortcutOf(ev("ArrowLeft"), cmds)).toBeNull();
    expect(shortcutOf(ev("s", { ctrlKey: true }), cmds)).toBeNull();
  });
  it("a closed <dialog> kept in the page is no window", () => {
    // the selector of a window open, as the page reads it
    expect(WINDOW_OPEN).toContain("[role=dialog]:not(dialog:not([open]))");
    expect(WINDOW_OPEN).toContain("dialog[open]");
    // a question (Confirm.tsx) is a window
    expect(WINDOW_OPEN).toContain("[role=alertdialog]");
  });
  it("runs it in the capture phase; a greyed one's key is eaten, not run", () => {
    page();
    let listener: ((e: KeyboardEvent) => void) | null = null;
    (globalThis as { window?: unknown }).window = {
      addEventListener: (t: string, f: (e: KeyboardEvent) => void, capture: boolean) => t === "keydown" && capture && (listener = f),
      removeEventListener: () => (listener = null),
    };
    const off = bindShortcuts(() => cmds);
    ran.length = 0;
    const save = ev("s", { ctrlKey: true });
    listener!(save);
    expect(ran).toEqual(["save"]);
    expect(save.preventDefault).toHaveBeenCalled();
    greyed = true;
    const f5 = ev("F5");
    listener!(f5);
    expect(ran).toEqual(["save"]);
    expect(f5.preventDefault).toHaveBeenCalled();
    expect(f5.stopPropagation).not.toHaveBeenCalled();
    const other = ev("q");
    listener!(other);
    expect(other.preventDefault).not.toHaveBeenCalled();
    // under a menu: F5 eaten (the page is not reloaded), nothing run, the menu still gets it
    page("ul.menu");
    const under = ev("F5");
    listener!(under);
    expect(ran).toEqual(["save"]);
    expect(under.preventDefault).toHaveBeenCalled();
    expect(under.stopPropagation).not.toHaveBeenCalled();
    const arrow = ev("ArrowLeft");
    listener!(arrow);
    expect(arrow.preventDefault).not.toHaveBeenCalled();
    off();
    expect(listener).toBeNull();
    greyed = false;
  });
  it("rule 1 counts `also` and reads both names of a key", () => {
    expect(checkRegistry(cmds, ["File", "Edit", "View", "Help"])).toEqual([]);
    const twice = [...cmds, { id: "view.back", menu: "View/Back", shortcut: "←", run: () => {} }, { id: "view.more", menu: "View/More", shortcut: "Ctrl+Shift+Q", also: ["Ctrl+Y"], run: () => {} }];
    expect(checkRegistry(twice, ["File", "Edit", "View", "Help"])).toEqual(["view.back: ← is already view.prev's", "view.more: Ctrl+Y is already edit.redo's"]);
    // a chord whole: Ctrl+K Ctrl+S is not Ctrl+S, but the same chord twice is
    const chords = [...cmds, { id: "file.saveAs", menu: "File/Save as", shortcut: "ctrl+k ctrl+s", run: () => {} }];
    expect(checkRegistry(chords, ["File", "Edit", "View", "Help"])).toEqual(["file.saveAs: Ctrl+K Ctrl+S is already file.saveAll's"]);
  });
  it("the menus show the keys by their names, and an item's tooltip", () => {
    const menus = buildMenus([...cmds, { id: "file.recent.1", menu: "File/Recent/a.dwg", tip: "/home/ola/a.dwg", run: () => {} }], ["File", "View"], (_k, f) => f);
    const view = menus[1].items;
    expect(view.find((e) => e.kind === "item" && e.id === "view.prev")).toMatchObject({ shortcut: "←" });
    expect(menus[0].items.find((e) => e.kind === "item" && e.id === "file.saveAll")).toMatchObject({ shortcut: "Ctrl+K Ctrl+S" });
    const recent = menus[0].items.find((e) => e.kind === "sub");
    expect(recent).toMatchObject({ items: [{ id: "file.recent.1", tip: "/home/ola/a.dwg" }] });
  });
});
