// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The toolbar (docs/manifest-interfejsu.md, chapter 6), from SELtrace's (gui/src/Toolbar.tsx,
// gui/src/Shell.tsx): one line of icon buttons in groups, each a command of the registry (the
// same icon, the same state as its menu item); the groups that do not fit go, whole and from the
// right (never the kept ones: file, edit, navigation), to the » menu at its end. Nothing wraps.
// The segment of the document's mode: two to four buttons stuck together, icon and a short word.

import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type Command, keyLabel, stateOf } from "./commands";
import { Icon } from "./Icons";
import { useTip } from "./Tip";

export interface Tool {
  id: string;
  icon: string;
  label: string;
  /** Compact text on a segmented button. The full label stays in its tooltip and accessible name. */
  shortLabel?: string;
  shortcut?: string;
  /** pressed (a toggle, the segment's chosen mode) */
  on?: boolean;
  disabled?: boolean;
  /** why it is greyed: in its tooltip */
  reason?: string;
  run: () => void;
}

/** a command of the registry as a button: its icon, its translated label, its state now */
export function toolOf(c: Command, label: string): Tool {
  const st = stateOf(c);
  return { id: c.id, icon: c.icon ?? "", label, shortcut: keyLabel(c.shortcut), on: c.checked?.(), disabled: !st.enabled, reason: st.reason, run: c.run };
}

const tipOf = (t: Tool) => `${t.label}${t.shortcut ? ` (${t.shortcut})` : ""}${t.disabled && t.reason ? ` — ${t.reason}` : ""}`;

/** a button of the toolbar or the palette: an icon, its name, key and reason in the tooltip */
export function ToolButton(props: { tool: Tool; withLabel?: boolean }) {
  const { tool } = props;
  const { bind, tip } = useTip(tipOf(tool));
  return (
    <button
      className={`tool${tool.on ? " on" : ""}${props.withLabel ? " labelled" : ""}`}
      // greyed but still showing its tooltip (a disabled button gets no pointer events)
      aria-disabled={tool.disabled || undefined}
      onClick={() => !tool.disabled && tool.run()}
      aria-pressed={tool.on === undefined ? undefined : tool.on}
      aria-label={tool.label}
      data-command={tool.id}
      {...bind}
    >
      <Icon name={tool.icon} />
      {props.withLabel && <span className="tool-label">{tool.shortLabel ?? tool.label}</span>}
      {tip}
    </button>
  );
}

/** a group of the palette: its tools stand together, a rule between groups */
export interface PaletteGroup {
  key: string;
  tools: Tool[];
}

/**
 * The palette of tools (chapter 7): upright at the left edge of the document, icons only (name
 * and key in the tooltip), the tool in use pressed (`on`); the buttons are commands of the
 * registry (`toolOf`), as the toolbar's. `tools` in one run, or `groups` (selection, measuring,
 * markup) with a rule between them, as the toolbar's groups; the empty ones are left out.
 */
export function ToolPalette(props: { label: string; tools?: Tool[]; groups?: PaletteGroup[]; children?: ReactNode }) {
  const groups = (props.groups ?? []).filter((g) => g.tools.length);
  return (
    <div className="palette" role="toolbar" aria-label={props.label} aria-orientation="vertical">
      {props.tools?.map((t) => (
        <ToolButton key={t.id} tool={t} />
      ))}
      {groups.map((g) => (
        <span key={g.key} className="palette-group" role="group" data-group={g.key}>
          {g.tools.map((t) => (
            <ToolButton key={t.id} tool={t} />
          ))}
        </span>
      ))}
      {props.children}
    </div>
  );
}

/** tools in groups by a key of each (a command's `group`), in the order they come: for ToolPalette's `groups` */
export function paletteGroups<T>(items: T[], key: (item: T) => string, tool: (item: T) => Tool): PaletteGroup[] {
  const out: PaletteGroup[] = [];
  for (const it of items) {
    const k = key(it);
    let g = out.find((x) => x.key === k);
    if (!g) out.push((g = { key: k, tools: [] }));
    g.tools.push(tool(it));
  }
  return out;
}

/** the segment of the document's mode: one (or, two documents side by side, two) pressed */
export function Seg(props: { tools: Tool[]; label: string }) {
  return (
    <span className="seg" role="group" aria-label={props.label}>
      {props.tools.map((t) => (
        <ToolButton key={t.id} tool={t} withLabel />
      ))}
    </span>
  );
}

export interface BarGroup {
  key: string;
  /** the buttons; or `node` for something else (the segment) */
  tools?: Tool[];
  node?: ReactNode;
  /** the group as menu items when it went to » (the segment's choices) */
  asMenu?: Tool[];
  /** never moved to » (file, edit, navigation) */
  keep?: boolean;
}

const GROUP_GUESS = 36;

export function Toolbar(props: { label: string; groups: BarGroup[]; end?: ReactNode; moreLabel: string }) {
  const bar = useRef<HTMLDivElement>(null);
  const widths = useRef(new Map<string, number>());
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(false);
  const groups = props.groups.filter((g) => g.node || (g.tools && g.tools.length));

  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // the widths of the groups shown, kept for when they are hidden
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    for (const child of Array.from(el.querySelectorAll<HTMLElement>(":scope > [data-group]"))) widths.current.set(child.dataset.group!, child.offsetWidth + 6);
    const endWidth = (el.querySelector<HTMLElement>(":scope > .bar-end")?.offsetWidth ?? 0) + 56;
    let room = width - endWidth;
    const next = new Set<string>();
    const guess = (g: BarGroup) => widths.current.get(g.key) ?? (g.tools?.length ?? 4) * GROUP_GUESS;
    for (const g of groups) room -= guess(g);
    for (let i = groups.length - 1; i >= 0 && room < 0; i--) {
      if (groups[i].keep) continue;
      next.add(groups[i].key);
      room += guess(groups[i]);
    }
    const same = next.size === hidden.size && [...next].every((k) => hidden.has(k));
    if (!same) setHidden(next);
  });

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (bar.current && !bar.current.querySelector(".more")?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", away);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("keydown", key);
    };
  }, [open]);

  const moved = groups.filter((g) => hidden.has(g.key));
  return (
    <div className="toolbar" role="toolbar" aria-label={props.label} ref={bar}>
      {groups
        .filter((g) => !hidden.has(g.key))
        .map((g) => (
          <span key={g.key} className="tool-group" data-group={g.key}>
            {g.node ?? g.tools!.map((tool) => <ToolButton key={tool.id} tool={tool} />)}
          </span>
        ))}
      <span className="spacer" />
      <span className="bar-end">
        {props.end}
        {moved.length > 0 && (
          <span className="more">
            <button className="tool" aria-haspopup="menu" aria-expanded={open} aria-label={props.moreLabel} onClick={() => setOpen((o) => !o)} data-command="toolbar.more">
              »
            </button>
            {open && (
              <ul className="menu right" role="menu" aria-label={props.moreLabel}>
                {moved.map((g, i) => [
                  i > 0 ? <li key={`${g.key}.sep`} className="sep" role="separator" /> : null,
                  ...(g.asMenu ?? g.tools ?? []).map((tool) => (
                    <li key={tool.id}>
                      <button
                        role={tool.on === undefined ? "menuitem" : "menuitemcheckbox"}
                        aria-checked={tool.on}
                        aria-disabled={tool.disabled}
                        className={tool.disabled ? "disabled" : ""}
                        data-command={tool.id}
                        onClick={() => {
                          if (tool.disabled) return;
                          setOpen(false);
                          tool.run();
                        }}
                      >
                        <span className="check">
                          <Icon name={tool.icon} size={16} />
                        </span>
                        <span className="label">
                          {tool.label}
                          {tool.disabled && tool.reason && <span className="reason">{tool.reason}</span>}
                        </span>
                        <span className="key">{tool.shortcut ?? ""}</span>
                      </button>
                    </li>
                  )),
                ])}
              </ul>
            )}
          </span>
        )}
      </span>
    </div>
  );
}
