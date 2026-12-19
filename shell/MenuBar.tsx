// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The menu bar (docs/manifest-interfejsu.md, chapter 5), from SELtrace's (gui/src/Menu.tsx): a
// click or a touch opens a menu; with one open the mouse moves between them (a finger does not);
// arrows walk the items, ← → the menus, Escape and a click away close. A submenu stands beside its
// row, fixed on the page (the menu scrolls and would clip it). When the menus and some room for
// the document's name do not fit (measured in the page's language), the bar folds into ☰ with
// the same menus in one list, their submenus opening in place.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import type { Entry, Menu } from "./commands";
import { useTip } from "./Tip";

/** room kept for the document's name before the bar folds (the default of `nameRoom`) */
const NAME_ROOM = 160;

type Item = Extract<Entry, { kind: "item" }>;

/** an item of a menu: its tooltip (`tip`, the reason it is greyed) for a resting mouse and a held finger */
function MenuItem(props: { e: Item; onChoose: (e: Item) => void; onEnter?: () => void }) {
  const { e } = props;
  const text = [e.tip, !e.enabled ? e.reason : undefined].filter(Boolean).join(" — ") || undefined;
  // a held finger: always a tooltip (the name and the key, chapter 11), so lifting it does not run the command
  const named = `${e.label}${e.shortcut ? ` (${e.shortcut})` : ""}`;
  const { bind, tip } = useTip(text, text ? `${named} — ${text}` : named);
  return (
    <button
      role={e.checked === undefined ? "menuitem" : e.radio ? "menuitemradio" : "menuitemcheckbox"}
      aria-checked={e.checked === undefined ? undefined : e.checked}
      aria-disabled={!e.enabled}
      className={e.enabled ? "" : "disabled"}
      onClick={() => props.onChoose(e)}
      data-command={e.id}
      {...bind}
      onPointerEnter={(p) => {
        bind.onPointerEnter(p);
        if (p.pointerType === "mouse") props.onEnter?.();
      }}
    >
      <span className="check">{e.checked ? (e.radio ? "●" : "✓") : ""}</span>
      <span className="label">
        {e.label}
        {!e.enabled && e.reason && <span className="reason">{e.reason}</span>}
      </span>
      <span className="key">{e.shortcut ?? ""}</span>
      {tip}
    </button>
  );
}

/** ☰ of the folded bar, with the family's tooltip */
function FoldButton(props: { label: string; open: boolean; onClick: () => void }) {
  const { bind, tip } = useTip(props.label);
  return (
    <button role="menuitem" aria-haspopup="menu" aria-expanded={props.open} className={`fold${props.open ? " on" : ""}`} onClick={props.onClick} data-menu="all" {...bind}>
      ☰<span className="sr-only">{props.label}</span>
      {tip}
    </button>
  );
}

/**
 * The menu bar. `nameRoom`: the pixels kept for the document's name (`.doc-name`) beside the
 * menus before they fold into ☰ (160 by default; less for a program with many menus).
 */
export function MenuBar(props: { menus: Menu[]; foldLabel: string; nameRoom?: number }) {
  const [open, setOpen] = useState<string | null>(null);
  const [sub, setSub] = useState<string | null>(null);
  // folded: the parts open in place, several at once (a menu and its submenu)
  const [inlineOpen, setInlineOpen] = useState<Set<string>>(new Set());
  const [folded, setFolded] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const full = useRef(0);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (bar.current && !bar.current.contains(e.target as Node)) setOpen(null);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(null);
      }
    };
    // in the capture phase: a press the page stops on its way up (a divider of Mosaic View, a frame)
    // closes the menu too (it stayed open: A-11 of Mosaic View's manual tests)
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [open]);
  useEffect(() => {
    setSub(null);
    setInlineOpen(new Set());
  }, [open]);

  // folded when the menus (measured unfolded, in the page's language) leave too little room
  const labels = props.menus.map((m) => m.label).join("|");
  useLayoutEffect(() => {
    full.current = 0;
    setFolded(false);
  }, [labels]);
  useLayoutEffect(() => {
    const el = bar.current;
    const row = el?.parentElement;
    if (!el || !row) return;
    const check = () => {
      // the menus' own buttons, not el.scrollWidth: that counts an open menu sticking out of the bar
      if (!folded) full.current = Array.from(el.children as HTMLCollectionOf<HTMLElement>).reduce((w, c) => w + c.offsetWidth, 0);
      const cs = getComputedStyle(row);
      const gap = parseFloat(cs.columnGap) || 0;
      let others = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      let n = 0;
      for (const c of Array.from(row.children) as HTMLElement[]) {
        const pos = getComputedStyle(c).position;
        if (pos === "absolute" || pos === "fixed" || c.hidden) continue;
        n++;
        // the name takes what is left; the menus are counted unfolded
        if (c !== el && !c.classList.contains("doc-name") && !c.classList.contains("spacer")) others += c.offsetWidth;
      }
      others += gap * Math.max(0, n - 1);
      const fold = row.clientWidth - others - full.current < (props.nameRoom ?? NAME_ROOM);
      if (fold !== folded) setFolded(fold);
    };
    check();
    // measured again when the row or anything in it changes size, not at every render of the page: the
    // measure forces the layout of the whole page, some milliseconds a click on one of hundreds of frames
    const ro = new ResizeObserver(check);
    ro.observe(row);
    for (const c of [...Array.from(row.children), ...Array.from(el.children)]) ro.observe(c);
    return () => ro.disconnect();
  }, [folded, labels, props.nameRoom]);

  const choose = (e: Item) => {
    if (!e.enabled) return;
    setOpen(null);
    e.run();
  };
  const onKey = (e: ReactKeyboardEvent) => {
    if (!open) {
      if (e.key === "ArrowDown" && e.target instanceof HTMLButtonElement) {
        e.preventDefault();
        e.target.click();
        requestAnimationFrame(() => bar.current?.querySelector<HTMLButtonElement>(".top-menu button")?.focus());
      }
      return;
    }
    const list = Array.from(bar.current?.querySelectorAll<HTMLButtonElement>(".menu.top-menu > li > button, .menu.top-menu .menu > li > button") ?? []);
    const at = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
      list[next]?.focus();
    } else if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && !folded) {
      e.preventDefault();
      const k = props.menus.findIndex((m) => m.id === open);
      const n = props.menus[(k + (e.key === "ArrowRight" ? 1 : props.menus.length - 1)) % props.menus.length];
      setOpen(n.id);
      requestAnimationFrame(() => bar.current?.querySelector<HTMLButtonElement>(".menu.top-menu > li > button")?.focus());
    }
  };
  const items = (list: Entry[], depth: number, inline: boolean): ReactNode =>
    list.map((e, i) => {
      if (e.kind === "sep") return <li key={`sep${i}`} className="sep" role="separator" />;
      if (e.kind === "head")
        return (
          <li key={`head${i}`} className="head" role="presentation">
            {e.label}
          </li>
        );
      if (e.kind === "sub") {
        const shown = inline ? inlineOpen.has(e.id) : sub === e.id;
        const toggle = () =>
          inline
            ? setInlineOpen((o) => {
                const n = new Set(o);
                if (n.has(e.id)) n.delete(e.id);
                else n.add(e.id);
                return n;
              })
            : setSub(e.id);
        return (
          <li
            key={e.id}
            className="has-sub"
            onPointerEnter={(p) => p.pointerType === "mouse" && !inline && setSub(e.id)}
            onPointerLeave={(p) => p.pointerType === "mouse" && !inline && setSub((s) => (s === e.id ? null : s))}
          >
            <button role="menuitem" aria-haspopup="menu" aria-expanded={shown} onClick={toggle} data-menu={e.id}>
              <span className="check" />
              <span className="label">{e.label}</span>
              <span className="key">{inline && shown ? "▾" : "▸"}</span>
            </button>
            {shown && (
              <ul
                className={`menu sub${inline ? " inline" : ""}`}
                role="menu"
                aria-label={e.label}
                ref={(el) => {
                  // beside its row, kept on the page: to its left when there is no room on its right, up when none below
                  if (!el || inline) return;
                  const w = el.offsetWidth;
                  const h = el.offsetHeight;
                  const row = el.parentElement!.getBoundingClientRect();
                  el.style.left = `${row.right + w > window.innerWidth ? Math.max(0, row.left - w) : row.right}px`;
                  el.style.top = `${Math.max(0, Math.min(row.top - 5, window.innerHeight - h - 4))}px`;
                }}
              >
                {items(e.items, depth + 1, inline)}
              </ul>
            )}
          </li>
        );
      }
      return (
        <li key={e.id}>
          <MenuItem e={e} onChoose={choose} onEnter={depth === 0 && !inline ? () => setSub(null) : undefined} />
        </li>
      );
    });

  if (folded) {
    const all: Entry[] = props.menus.map((m) => ({ kind: "sub", id: `top:${m.id}`, label: m.label, items: m.items }));
    return (
      <div className="menubar folded" role="menubar" ref={bar} onKeyDown={onKey}>
        <div className="top">
          <FoldButton label={props.foldLabel} open={open === "all"} onClick={() => setOpen((o) => (o ? null : "all"))} />
          {open === "all" && (
            <ul className="menu top-menu folded-menu" role="menu" aria-label={props.foldLabel}>
              {items(all, 0, true)}
            </ul>
          )}
        </div>
      </div>
    );
  }
  return (
    <div className="menubar" role="menubar" ref={bar} onKeyDown={onKey}>
      {props.menus.map((m) => (
        <div key={m.id} className="top">
          <button
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={open === m.id}
            className={open === m.id ? "on" : ""}
            onClick={() => setOpen((o) => (o === m.id ? null : m.id))}
            onPointerEnter={(p) => p.pointerType === "mouse" && open && setOpen(m.id)}
            data-menu={m.id}
          >
            {m.label}
          </button>
          {open === m.id && (
            <ul className="menu top-menu" role="menu" aria-label={m.label}>
              {items(m.items, 0, false)}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}
