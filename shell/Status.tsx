// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// A choice of the document's context in the status bar (docs/manifest-interfejsu.md, chapter 10),
// from SELtrace's (gui/src/Shell.tsx), SELforge's .status-btn and SELect's StatusMenu: its label
// and value, a menu opening upwards (the sheet, the layer, the page, the HDU, the branch, the
// part), with heads between groups of choices, a filter at its top for a long list, actions
// after the choices ("Add a variant…"), and `open` for a menu command that opens it (rule 1:
// the status bar is not the only way to it). And `MenuButton`: a button with a menu downwards,
// for a panel's head.

import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTip } from "./Tip";

export interface StatusChoice {
  value: string;
  label: string;
  on?: boolean;
}

export type StatusEntry =
  | { kind: "choice"; value: string; label: ReactNode; /** what the filter reads (the label's text, or the value) */ text?: string; on?: boolean; /** at the right of the row */ note?: string }
  | { kind: "head"; label: string }
  | { kind: "action"; id: string; label: string; run: () => void };

/**
 * The filter of a list: each word (split by spaces) somewhere in the text, case aside; in a word
 * `?` is one character, `*` any number.
 */
export function matchWords(filter: string, text: string): boolean {
  return filter
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => new RegExp(w.replace(/[.+^${}()|[\]\\-]/g, "\\$&").replace(/\?/g, ".").replace(/\*/g, ".*"), "i").test(text));
}

/** the entries a filter leaves: the choices it matches, the actions, the heads with a choice under them */
export function filterEntries(entries: StatusEntry[], filter: string, match: (filter: string, text: string) => boolean = matchWords): StatusEntry[] {
  const shown = entries.filter((e) => e.kind !== "choice" || !filter.trim() || match(filter, e.text ?? (typeof e.label === "string" ? e.label : e.value)));
  return shown.filter((e, i) => e.kind !== "head" || shown[i + 1]?.kind === "choice");
}

export function StatusButton(props: {
  id: string;
  label: string;
  value: ReactNode;
  /** the choices (the simple form) */
  choices?: StatusChoice[];
  /** or the entries: choices, heads, actions */
  entries?: StatusEntry[];
  onChoose?: (v: string) => void;
  tip?: string;
  /** a filter over the choices, with this placeholder */
  filter?: string;
  /** whether a choice's text passes the filter (matchWords when not given) */
  match?: (filter: string, text: string) => boolean;
  /** opened from outside (a menu command): the menu follows it, and its closing calls onOpen(false) */
  open?: boolean;
  onOpen?: (open: boolean) => void;
}) {
  const [own, setOwn] = useState(false);
  const open = props.open ?? own;
  const { onOpen } = props;
  const [filter, setFilter] = useState("");
  const box = useRef<HTMLSpanElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const { bind, tip } = useTip(props.tip ?? props.label);
  const entries: StatusEntry[] = props.entries ?? (props.choices ?? []).map((c) => ({ kind: "choice", value: c.value, label: c.label, text: c.label, on: c.on }));
  const setOpen = (o: boolean) => (onOpen ? onOpen(o) : setOwn(o));
  useEffect(() => {
    if (!open) {
      setFilter("");
      return;
    }
    const close = () => (onOpen ? onOpen(false) : setOwn(false));
    const away = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && close();
    // Escape in the filter clears it first (its own handler)
    const key = (e: KeyboardEvent) => e.key === "Escape" && !(e.target as HTMLElement)?.closest?.(".status-filter") && close();
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    // the filter takes the keyboard; the chosen entry is scrolled into view
    const f = requestAnimationFrame(() => {
      list.current?.querySelector<HTMLInputElement>(".status-filter input")?.focus();
      list.current?.querySelector('[aria-checked="true"]')?.scrollIntoView?.({ block: "nearest" });
    });
    return () => {
      cancelAnimationFrame(f);
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key);
    };
  }, [open, onOpen]);
  const kept = filterEntries(entries, filter, props.match);
  const choose = (v: string) => {
    setOpen(false);
    props.onChoose?.(v);
  };
  const can = entries.length > 0;
  return (
    <span className="status-item" ref={box} data-status={props.id}>
      <button className="status-choice" aria-disabled={!can || undefined} aria-haspopup={can ? "menu" : undefined} aria-expanded={can ? open : undefined} onClick={() => can && setOpen(!open)} {...bind}>
        <span className="status-label">{props.label}</span> {props.value}
        {can && <span className="caret">▴</span>}
        {tip}
      </button>
      {open && can && (
        <ul className="menu up" role="menu" aria-label={props.label} ref={list}>
          {props.filter !== undefined && (
            <li className="status-filter" role="presentation">
              <input
                type="search"
                value={filter}
                placeholder={props.filter}
                aria-label={props.filter}
                spellCheck={false}
                enterKeyHint="go"
                onChange={(e) => setFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.stopPropagation();
                    if (filter) setFilter("");
                    else setOpen(false);
                  } else if (e.key === "Enter") {
                    const first = kept.find((x) => x.kind === "choice");
                    if (first?.kind === "choice") choose(first.value);
                  }
                }}
              />
            </li>
          )}
          {kept.map((e, i) =>
            e.kind === "head" ? (
              <li key={`h${i}`} className="head" role="presentation">
                {e.label}
              </li>
            ) : e.kind === "action" ? (
              [
                i > 0 && kept[i - 1].kind !== "action" ? <li key={`s${i}`} className="sep" role="separator" /> : null,
                <li key={e.id}>
                  <button
                    role="menuitem"
                    data-command={e.id}
                    onClick={() => {
                      setOpen(false);
                      e.run();
                    }}
                  >
                    <span className="check" />
                    <span className="label">{e.label}</span>
                    <span className="key" />
                  </button>
                </li>,
              ]
            ) : (
              <li key={`c:${e.value}`}>
                <button role="menuitemradio" aria-checked={!!e.on} onClick={() => choose(e.value)} data-value={e.value}>
                  <span className="check">{e.on ? "●" : ""}</span>
                  <span className="label">{e.label}</span>
                  <span className="key">{e.note ?? ""}</span>
                </button>
              </li>
            ),
          )}
        </ul>
      )}
    </span>
  );
}

export interface MenuRow {
  id: string;
  label: string;
  checked?: boolean;
  radio?: boolean;
  disabled?: boolean;
  /** a rule above this row */
  sep?: boolean;
  run: () => void;
}

/**
 * A small button with a menu opening downwards, for the head of a panel (chapter 8: the panel's
 * own controls; SELscope: the panel of the lower pane). The rows are the menus' (.menu, --hit,
 * ✓ / ●), the button has the family's tooltip; Escape and a touch beside close it.
 */
export function MenuButton(props: { label: ReactNode; tip: string; rows: MenuRow[]; className?: string; command?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const { bind, tip } = useTip(props.tip);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <span className="menu-button" ref={box}>
      <button className={`tool${props.className ? ` ${props.className}` : ""}${open ? " on" : ""}`} aria-haspopup="menu" aria-expanded={open} aria-label={props.tip} data-command={props.command} onClick={() => setOpen((o) => !o)} {...bind}>
        {props.label}
        {tip}
      </button>
      {open && (
        <ul className="menu right" role="menu" aria-label={props.tip}>
          {props.rows.map((r) => [
            r.sep ? <li key={`${r.id}.sep`} className="sep" role="separator" /> : null,
            <li key={r.id}>
              <button
                role={r.checked === undefined ? "menuitem" : r.radio ? "menuitemradio" : "menuitemcheckbox"}
                aria-checked={r.checked}
                aria-disabled={r.disabled || undefined}
                className={r.disabled ? "disabled" : ""}
                data-command={r.id}
                onClick={() => {
                  if (r.disabled) return;
                  setOpen(false);
                  r.run();
                }}
              >
                <span className="check">{r.checked ? (r.radio ? "●" : "✓") : ""}</span>
                <span className="label">{r.label}</span>
                <span className="key" />
              </button>
            </li>,
          ])}
        </ul>
      )}
    </span>
  );
}
