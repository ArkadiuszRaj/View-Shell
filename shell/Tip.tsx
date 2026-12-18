// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The tooltip of the family (docs/manifest-interfejsu.md, chapter 11): shown when the mouse rests
// on a control and when a finger is held on it (a finger has no hover; `title` never shows on a
// touch screen). Lifting the finger after the tooltip came does not press the control.

import { type AnchorHTMLAttributes, type ButtonHTMLAttributes, type HTMLAttributes, type MouseEvent, type PointerEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

function fitTip(tip: HTMLElement | null) {
  if (!tip) return;
  const r = tip.getBoundingClientRect();
  const left = Math.max(8, Math.min(r.left, window.innerWidth - r.width - 8));
  const top = Math.max(8, Math.min(r.top, window.innerHeight - r.height - 8));
  tip.style.left = `${left + r.width / 2}px`;
  tip.style.top = `${top + (tip.classList.contains("up") ? r.height : 0)}px`;
}

const HOLD_MS = 500;
const HOVER_MS = 450;
const LINGER_MS = 1500;

export interface TipBind {
  onPointerEnter: (e: PointerEvent) => void;
  onPointerLeave: (e: PointerEvent) => void;
  onPointerDown: (e: PointerEvent) => void;
  onPointerUp: (e: PointerEvent) => void;
  onPointerCancel: (e: PointerEvent) => void;
  onContextMenu: (e: MouseEvent) => void;
  onClickCapture: (e: MouseEvent) => void;
  "aria-describedby"?: string;
}

/**
 * The handlers for a control and its tooltip (to be put next to it). `heldText`: the text for a held
 * finger when it differs from the resting mouse's (a menu item: its name and key for the finger,
 * which cannot see them lift; nothing for the mouse, which reads them in the menu)
 */
export function useTip(text: string | undefined, heldText?: string): { bind: TipBind; tip: ReactNode } {
  const id = useId();
  const holdText = heldText ?? text;
  const [at, setAt] = useState<{ x: number; y: number; up: boolean; t: string } | null>(null);
  const timer = useRef<number | null>(null);
  const held = useRef(false);
  const el = useRef<HTMLElement | null>(null);
  const clear = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  useEffect(() => {
    if (!at) return;
    const dismiss = () => {
      clear();
      setAt(null);
    };
    document.addEventListener("pointerdown", dismiss, true);
    return () => document.removeEventListener("pointerdown", dismiss, true);
  }, [at]);
  const show = (t: string) => {
    const r = el.current?.getBoundingClientRect();
    if (!r) return;
    // below the control, or above it near the bottom of the window
    const up = r.bottom + 40 > window.innerHeight;
    setAt({ x: Math.min(Math.max(r.left + r.width / 2, 8), window.innerWidth - 8), y: up ? r.top - 6 : r.bottom + 6, up, t });
  };
  const later = (ms: number, f: () => void) => {
    clear();
    timer.current = window.setTimeout(f, ms);
  };
  const bind: TipBind = {
    onPointerEnter: (e) => {
      el.current = e.currentTarget as HTMLElement;
      if (text && e.pointerType === "mouse") later(HOVER_MS, () => show(text));
    },
    onPointerLeave: (e) => {
      if (e.pointerType === "mouse") {
        clear();
        setAt(null);
      }
    },
    onPointerDown: (e) => {
      el.current = e.currentTarget as HTMLElement;
      held.current = false;
      // any pointer puts away a tooltip shown (a quick tap after a held finger too)
      clear();
      setAt(null);
      if (e.pointerType === "mouse") return;
      if (holdText)
        later(HOLD_MS, () => {
          held.current = true;
          show(holdText);
        });
    },
    onPointerUp: (e) => {
      if (e.pointerType === "mouse") return;
      if (held.current) later(LINGER_MS, () => setAt(null));
      else clear();
    },
    onPointerCancel: () => {
      clear();
      setAt(null);
    },
    // the long press of a finger is the tooltip, not the browser's menu
    onContextMenu: (e) => {
      if (held.current || timer.current !== null) e.preventDefault();
    },
    onClickCapture: (e) => {
      if (held.current) {
        held.current = false;
        e.preventDefault();
        e.stopPropagation();
      }
    },
    "aria-describedby": text ? id : undefined,
  };
  const tip =
    at ? (
      <span ref={fitTip} id={id} role="tooltip" className={`tip${at.up ? " up" : ""}`} style={{ left: at.x, top: at.y }}>
        {at.t}
      </span>
    ) : text ? (
      <span id={id} hidden>
        {text}
      </span>
    ) : null;
  return { bind, tip };
}

type Handlers = Partial<Record<keyof TipBind, unknown>>;

/**
 * The tooltip's handlers put together with the caller's own (`onPointerDown`, `onContextMenu`…):
 * both run, the caller's first; a click the tooltip swallowed (the finger lifted after it came)
 * does not reach the caller's `onClickCapture`. `aria-describedby` keeps both.
 */
export function withTip<P extends Handlers>(props: P, bind: TipBind): P & TipBind {
  const out: Record<string, unknown> = { ...props };
  for (const k of Object.keys(bind) as (keyof TipBind)[]) {
    const ours = bind[k];
    const theirs = props[k];
    if (k === "aria-describedby") out[k] = [theirs, ours].filter(Boolean).join(" ") || undefined;
    else if (typeof theirs !== "function") out[k] = ours;
    else if (k === "onClickCapture")
      out[k] = (e: MouseEvent) => {
        (ours as (e: MouseEvent) => void)(e);
        if (!e.isPropagationStopped()) (theirs as (e: MouseEvent) => void)(e);
      };
    else
      out[k] = (e: never) => {
        (theirs as (e: never) => void)(e);
        (ours as (e: never) => void)(e);
      };
  }
  return out as unknown as P & TipBind;
}

/** A button with the family's tooltip. */
export function TipButton(props: ButtonHTMLAttributes<HTMLButtonElement> & { tip?: string }) {
  const { tip: text, children, ...rest } = props;
  const { bind, tip } = useTip(text);
  return (
    <button {...withTip(rest, bind)}>
      {children}
      {tip}
    </button>
  );
}

/** A link with the family's tooltip. */
export function TipLink(props: AnchorHTMLAttributes<HTMLAnchorElement> & { tip?: string }) {
  const { tip: text, children, ...rest } = props;
  const { bind, tip } = useTip(text);
  return (
    <a {...withTip(rest, bind)}>
      {children}
      {tip}
    </a>
  );
}

/**
 * A text with the family's tooltip, for what says more than it shows: the document's full path,
 * a readout of the status bar, a chip. Give it `tabIndex={0}` when the keyboard is to reach it.
 */
export function TipSpan(props: HTMLAttributes<HTMLSpanElement> & { tip?: string }) {
  const { tip: text, children, ...rest } = props;
  const { bind, tip } = useTip(text);
  return (
    <span {...withTip(rest, bind)}>
      {children}
      {tip}
    </span>
  );
}

const SLOP = 10;

/**
 * The `title` of any element shown to a held finger (a touch screen never shows a title), for
 * the explanations of a program's own controls that are not the family's (the rows of a tree,
 * the fields of a dialog): a finger held 500 ms on an element with a `title` (or inside one)
 * shows it in the family's tooltip; lifting it then does not press the element; a moving finger
 * (a scroll) gives it up. The mouse keeps the browser's own title; the family's controls (with
 * their own tooltip, `aria-describedby`) are left to it. Returns its remover.
 */
export function holdTitles(): () => void {
  let timer: number | null = null;
  let hide: number | null = null;
  let start: { x: number; y: number } | null = null;
  let swallow = false;
  let tip: HTMLElement | null = null;
  const clear = () => {
    if (timer !== null) window.clearTimeout(timer);
    timer = null;
  };
  const remove = () => {
    if (hide !== null) window.clearTimeout(hide);
    hide = null;
    tip?.remove();
    tip = null;
  };
  const show = (el: HTMLElement, text: string) => {
    remove();
    const r = el.getBoundingClientRect();
    const up = r.bottom + 40 > window.innerHeight;
    tip = document.createElement("span");
    tip.className = `tip hold-tip${up ? " up" : ""}`;
    tip.setAttribute("role", "tooltip");
    tip.textContent = text;
    tip.style.left = `${Math.min(Math.max(r.left + r.width / 2, 8), window.innerWidth - 8)}px`;
    tip.style.top = `${up ? r.top - 6 : r.bottom + 6}px`;
    document.body.appendChild(tip);
    fitTip(tip);
  };
  const down = (e: globalThis.PointerEvent) => {
    clear();
    remove();
    swallow = false;
    if (e.pointerType === "mouse") return;
    const el = (e.target as Element | null)?.closest?.<HTMLElement>("[title]");
    if (!el || el.closest("[aria-describedby]")) return;
    const text = el.getAttribute("title");
    if (!text) return;
    start = { x: e.clientX, y: e.clientY };
    timer = window.setTimeout(() => {
      timer = null;
      swallow = true;
      show(el, text);
    }, HOLD_MS);
  };
  const move = (e: globalThis.PointerEvent) => {
    if (start && timer !== null && Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLOP) clear();
  };
  const up = (e: globalThis.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    clear();
    if (tip) hide = window.setTimeout(remove, LINGER_MS);
  };
  const cancel = () => {
    clear();
    remove();
    swallow = false;
  };
  // the finger lifted after the tooltip came: not a press
  const click = (e: globalThis.MouseEvent) => {
    if (!swallow) return;
    swallow = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const menu = (e: globalThis.MouseEvent) => {
    if (swallow || timer !== null) e.preventDefault();
  };
  const on: [string, (e: never) => void][] = [
    ["pointerdown", down],
    ["pointermove", move],
    ["pointerup", up],
    ["pointercancel", cancel],
    ["click", click],
    ["contextmenu", menu],
    ["scroll", cancel],
  ];
  for (const [t, f] of on) window.addEventListener(t, f as EventListener, true);
  return () => {
    cancel();
    for (const [t, f] of on) window.removeEventListener(t, f as EventListener, true);
  };
}

let installed: (() => void) | null = null;
/** holdTitles once for the page (main.tsx): a second call does nothing; returns the remover */
export function installHoldTitles(): () => void {
  if (!installed) {
    const off = holdTitles();
    installed = () => {
      off();
      installed = null;
    };
  }
  return installed;
}
