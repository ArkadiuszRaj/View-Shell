// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// One definition of a command (docs/manifest-interfejsu.md, chapter 4): the menu bar, the
// toolbar, the shortcuts and the context menu read the same registry, so an item, its icon and
// its key cannot drift apart. The menus are built from the commands' menu paths.

/** A command of the program. */
export interface Command {
  /** "file.open", "view.theme.dark" */
  id: string;
  /** Its place in the menu bar: "File/Open", "View/Theme/Dark" (a submenu: one level at most) */
  menu: string;
  /** The label, when not the last part of the path (it is translated by the caller) */
  label?: string;
  /** An icon of the toolbar or the palette (shell/Icons.tsx) */
  icon?: string;
  /** "Ctrl+S", "F1", "←" (or "ArrowLeft": read through keyLabel); the menu shows it. A chord: its
   * presses by spaces, "Ctrl+K Ctrl+S" (shown and checked whole; bindShortcuts does not press it) */
  shortcut?: string;
  /** more keys of the same command, not shown: "Backspace" for Delete, "=" for "+", "?" for F1 */
  also?: string[];
  /** the tooltip of its menu item, when it says more than the label (the full path of a recent file) */
  tip?: string;
  /** Items of one group stand together; a rule between groups */
  group?: string;
  /** false or a reason (a string, said under the item and in the tooltip): greyed */
  enabled?: () => boolean | string;
  /** ✓ (or ● with `radio`) */
  checked?: () => boolean;
  radio?: string;
  /** "…" after the label: it asks something before it does it */
  dialog?: boolean;
  run: () => void;
}

export type Entry =
  | { kind: "item"; id: string; label: string; shortcut?: string; enabled: boolean; checked?: boolean; radio?: boolean; reason?: string; tip?: string; run: () => void }
  | { kind: "sub"; id: string; label: string; items: Entry[] }
  | { kind: "head"; label: string }
  | { kind: "sep" };

export interface Menu {
  id: string;
  label: string;
  items: Entry[];
}

/** A command's state now: whether it can run and why not. */
export function stateOf(c: Command): { enabled: boolean; reason?: string } {
  const e = c.enabled?.();
  return e === undefined || e === true ? { enabled: true } : { enabled: false, reason: typeof e === "string" ? e : undefined };
}

/**
 * The menus in the order of `tops`, from the commands' paths. `label(key, fallback)` translates a
 * menu ("File"), a submenu ("View/Theme") or a command (its id). Groups are kept in the order the
 * commands come; a rule between them.
 */
export function buildMenus(commands: Command[], tops: string[], label: (key: string, fallback: string) => string): Menu[] {
  return tops.map((top) => {
    const items: Entry[] = [];
    const subs = new Map<string, Extract<Entry, { kind: "sub" }>>();
    const lastGroup = new Map<Entry[], string | undefined>();
    const push = (list: Entry[], e: Entry, group: string | undefined) => {
      if (list.length && lastGroup.get(list) !== group) list.push({ kind: "sep" });
      lastGroup.set(list, group);
      list.push(e);
    };
    for (const c of commands) {
      const path = c.menu.split("/");
      if (path[0] !== top) continue;
      const st = stateOf(c);
      const name = c.label ?? path[path.length - 1];
      const item: Entry = {
        kind: "item",
        id: c.id,
        label: label(c.id, name) + (c.dialog ? "…" : ""),
        shortcut: keyLabel(c.shortcut),
        enabled: st.enabled,
        reason: st.reason,
        checked: c.checked ? c.checked() : undefined,
        radio: c.radio ? true : undefined,
        tip: c.tip,
        run: c.run,
      };
      if (path.length > 2) {
        const key = path.slice(0, 2).join("/");
        let sub = subs.get(key);
        if (!sub) {
          sub = { kind: "sub", id: key, label: label(key, path[1]), items: [] };
          subs.set(key, sub);
          push(items, sub, c.group);
        }
        push(sub.items, item, c.radio ?? c.group);
      } else push(items, item, c.group);
    }
    return { id: top, label: label(top, top), items };
  });
}

/** the names of the keys as the menus show them (KeyboardEvent.key → the name) */
const NAMES: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Left: "←",
  Right: "→",
  Up: "↑",
  Down: "↓",
  Escape: "Esc",
  " ": "Space",
  Spacebar: "Space",
  Del: "Delete",
};
const MODS: Record<string, string> = { Ctrl: "Ctrl", Control: "Ctrl", Cmd: "Ctrl", Meta: "Ctrl", Alt: "Alt", Option: "Alt", Shift: "Shift" };

/**
 * A key as people read it and the menus show it: "Alt+ArrowLeft" → "Alt+←", "Escape" → "Esc",
 * " " → "Space", "ctrl+s" → "Ctrl+S"; the modifiers in the order Ctrl, Alt, Shift. A chord, its
 * presses split by spaces, each written so: "Ctrl+K Ctrl+ArrowLeft" → "Ctrl+K Ctrl+←". The registry
 * may write either; the menus, the tooltips and the matching of a key go through this.
 */
export function keyLabel(k: string): string;
export function keyLabel(k: string | undefined): string | undefined;
export function keyLabel(k: string | undefined): string | undefined {
  if (!k) return k;
  if (isChord(k)) return k.trim().split(/\s+/).map(oneKey).join(" ");
  return oneKey(k);
}

/** one press of a key (keyLabel without the chords) */
function oneKey(k: string): string {
  const parts = k === "+" ? ["+"] : k.endsWith("++") ? [...k.slice(0, -2).split("+"), "+"] : k.split("+");
  const key = parts.pop()!;
  const mods = new Set(parts.map((m) => MODS[m[0].toUpperCase() + m.slice(1).toLowerCase()] ?? m));
  const name = NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key[0].toUpperCase() + key.slice(1));
  return [...["Ctrl", "Alt", "Shift"].filter((m) => mods.has(m)), name].join("+");
}

/**
 * The key combination of a KeyboardEvent, as the menus write it ("Ctrl+Shift+Z", "Alt+←", "+",
 * "?", "Space", "F5"). Shift is said with the named keys (Shift+Tab, Shift+↑) and with a letter
 * under Ctrl or Alt (Ctrl+Shift+Z is not Ctrl+Z); not with a sign it makes ("+", "?", "Ctrl++").
 * A digit or the backquote under Ctrl is read by the key's place (KeyboardEvent.code): Ctrl+Shift+1
 * gives "!" on one layout and something else on another.
 */
export function comboOf(e: KeyboardEvent): string {
  // Chrome's autofill sends a keydown without a key
  if (!e.key) return "";
  const ctrl = e.ctrlKey || e.metaKey;
  const digit = e.code ? /^Digit([0-9])$/.exec(e.code) : null;
  if (ctrl && !e.altKey && (digit || e.code === "Backquote")) return `Ctrl+${e.shiftKey ? "Shift+" : ""}${digit ? digit[1] : "`"}`;
  const parts: string[] = [];
  if (ctrl) parts.push("Ctrl");
  if (e.altKey) parts.push("Alt");
  const named = e.key.length > 1 || e.key === " ";
  if (e.shiftKey && (named || ((ctrl || e.altKey) && /^\p{L}$/u.test(e.key)))) parts.push("Shift");
  parts.push(NAMES[e.key] ?? (e.key.length === 1 ? e.key.toUpperCase() : e.key));
  return parts.join("+");
}

/** The browser keeps these for itself (chapter 12): a program does not take them. */
export const BROWSER_KEYS = new Set(["Ctrl+W", "Ctrl+T", "Ctrl+N", "Ctrl+Tab", "Ctrl+Shift+Tab", "Ctrl+L"]);

/** every key of a command (its `shortcut` first, then `also`), as the menus write them; a chord whole ("Ctrl+K Ctrl+S") */
export const keysOf = (c: Command): string[] => [c.shortcut, ...(c.also ?? [])].filter((k): k is string => !!k).map((k) => keyLabel(k));

/** a chord: two presses or more, "Ctrl+K Ctrl+S" */
export const isChord = (k: string): boolean => /\S\s+\S/.test(k);

/** a function key, with modifiers or without: "F5", "Shift+F3" */
export const isFKey = (combo: string): boolean => /(^|\+)F\d{1,2}$/.test(combo);

/** a field that takes typing (not a list of choices, a check box, a radio, a button, a slider: controlKeeps) */
export function isTextField(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  if (el.tagName === "BUTTON" && el.closest?.(".menubar")) return combo === "Enter" || combo === "Space" || combo === "↓";
  if (el.isContentEditable) return true;
  if (el.tagName === "TEXTAREA") return true;
  if (el.tagName !== "INPUT") return false;
  return !["checkbox", "radio", "button", "submit", "reset", "range", "color", "file", "image"].includes((el as HTMLInputElement).type);
}

const ARROWS = ["←", "→", "↑", "↓"];
const SLIDER_KEEPS = new Set([...ARROWS, "Home", "End", "PageUp", "PageDown"]);
const SELECT_KEEPS = new Set([...SLIDER_KEEPS, "Space", "Enter"]);

/**
 * Whether a control in focus keeps a plain key (no Ctrl, no Alt) for itself: a slider
 * (`input[type=range]`) its arrows, Home, End, PageUp, PageDown; a list of choices (`select`) the
 * same, Space, Enter and the letters and signs (it finds its choice by them); a check box or a
 * radio Space (it ticks). Their other keys are the commands' (G after a click on "Grid" still
 * toggles the grid), as the combinations with Ctrl or Alt and the F keys of all of them.
 */
export function controlKeeps(t: EventTarget | null, combo: string): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  if (el.tagName === "BUTTON" && el.closest?.(".menubar")) return combo === "Enter" || combo === "Space" || combo === "↓";
  if (el.tagName === "SELECT") return SELECT_KEEPS.has(combo) || [...combo].length === 1;
  if (el.tagName !== "INPUT") return false;
  const type = (el as HTMLInputElement).type;
  if (type === "range") return SLIDER_KEEPS.has(combo);
  if (type === "checkbox" || type === "radio") return combo === "Space";
  return false;
}

/** what a field of text keeps for itself even with Ctrl: its editing keys */
const FIELD_KEEPS = new Set(["Ctrl+A", "Ctrl+C", "Ctrl+V", "Ctrl+X", "Ctrl+Z", "Ctrl+Y", "Ctrl+Shift+Z", "Ctrl+←", "Ctrl+→", "Ctrl+Shift+←", "Ctrl+Shift+→", "Ctrl+Backspace", "Ctrl+Delete", "Ctrl+Home", "Ctrl+End", "Ctrl+Shift+Home", "Ctrl+Shift+End"]);

/**
 * Whether a combination goes to the commands from a field of text: one with Ctrl or Alt (Ctrl+S
 * while typing a label saves, Ctrl+F finds), but not the field's own editing keys (Ctrl+C, Ctrl+Z,
 * Ctrl+←…), and the function keys (F5 steps in a console). Plain keys stay the field's.
 */
export function passesField(combo: string): boolean {
  if (isFKey(combo)) return true;
  return /^(Ctrl|Alt)\+/.test(combo) && !FIELD_KEEPS.has(combo);
}

/** a window over the page: `[role=dialog]` or `dialog[open]`, not a closed `<dialog>` kept in the page */
export const WINDOW_OPEN = "ul.menu, [role=dialog]:not(dialog:not([open])), [role=alertdialog]:not(dialog:not([open])), dialog[open]";

/**
 * The keys belong to something else now: an open menu (it walks its items with the arrows), a
 * window over the page (`[role=dialog]`, `[role=alertdialog]`: a question of Confirm.tsx,
 * `dialog[open]`: its own keys; a closed `<dialog>`, even with `role="dialog"`, is none), an element that takes its own keys (`data-own-keys`: a graph
 * moving its point with the arrows). bindShortcuts' default.
 */
export function keysAside(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (t?.closest?.("[data-own-keys]")) return true;
  return typeof document !== "undefined" && !!document.querySelector(WINDOW_OPEN);
}

export interface ShortcutOptions {
  /** the keys belong to something else (default: keysAside): no command runs, the key goes on
   * (an F key of a command is eaten all the same: F5 must not reload the page under a window) */
  aside?: (e: KeyboardEvent) => boolean;
  /** which combinations go to the commands from a field of text (default: passesField) */
  inFields?: (combo: string) => boolean;
}

/**
 * The command a key event runs, and whether it is to be run: null when the key is not the
 * commands' (no command has it, it is the browser's, it belongs to a field, to a control in focus
 * (`controlKeeps`) or to `aside`); `run: false` for a greyed command, and for a command's F key
 * while `aside`, whose key is eaten all the same (F5 must not reload the page). A chord of the
 * registry is no single key: it is not found here.
 */
export function shortcutOf(e: KeyboardEvent, commands: Command[], opts: ShortcutOptions = {}): { command: Command; run: boolean } | null {
  const combo = comboOf(e);
  if (!combo || BROWSER_KEYS.has(combo)) return null;
  if (isTextField(e.target) && !(opts.inFields ?? passesField)(combo)) return null;
  if (controlKeeps(e.target, combo)) return null;
  const command = commands.find((c) => keysOf(c).includes(combo));
  if ((opts.aside ?? keysAside)(e)) return command && isFKey(combo) ? { command, run: false } : null;
  if (!command) return null;
  return { command, run: stateOf(command).enabled };
}

/**
 * Runs the command of a key (its `shortcut` or one of `also`), in the capture phase (before the
 * page's own handlers); not the browser's keys, in a field of text only what `inFields` lets
 * through, not a control's own keys (`controlKeeps`), nothing while `aside` (but a command's F key
 * is eaten). The key of a greyed command does nothing, but not the browser's either. A chord is
 * not pressed here (a program with chords has its own way). Returns the listener's remover.
 */
export function bindShortcuts(commands: () => Command[], opts: ShortcutOptions = {}): () => void {
  const on = (e: KeyboardEvent) => {
    const hit = shortcutOf(e, commands(), opts);
    if (!hit) return;
    e.preventDefault();
    if (!hit.run) return;
    e.stopPropagation();
    hit.command.run();
  };
  window.addEventListener("keydown", on, true);
  return () => window.removeEventListener("keydown", on, true);
}

/**
 * Rule 1 of the manifest, for a test: every command is in a menu that is shown, no two share a
 * key (its shortcut or one of `also`, "ArrowLeft" and "←" the same; a chord whole: "Ctrl+K Ctrl+S"
 * is not "Ctrl+S"), none takes a browser's key. The problems, as sentences.
 */
export function checkRegistry(commands: Command[], tops: string[]): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  const keys = new Map<string, string>();
  for (const c of commands) {
    if (ids.has(c.id)) out.push(`${c.id}: two commands with this id`);
    ids.add(c.id);
    const path = c.menu.split("/");
    if (!tops.includes(path[0])) out.push(`${c.id}: its menu ${path[0]} is not in the menu bar`);
    if (path.length < 2 || path.length > 3) out.push(`${c.id}: ${c.menu} is not Menu/Item or Menu/Submenu/Item`);
    for (const k of keysOf(c)) {
      if (BROWSER_KEYS.has(k)) out.push(`${c.id}: ${k} belongs to the browser`);
      const other = keys.get(k);
      if (other && other !== c.id) out.push(`${c.id}: ${k} is already ${other}'s`);
      keys.set(k, c.id);
    }
  }
  return out;
}
