// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The rail of panels and its panel (docs/manifest-interfejsu.md, chapter 8), from SELtrace's
// (gui/src/Shell.tsx): tabs with an icon and a short label at the right edge, one panel open at a
// time, its tab again closes it; the panel's head (title, its own controls) and a handle at its
// left edge for its width (a double click or a double tap: the default). Below 900 px the panel
// lies over the document, and a touch on the document beside it puts it away.

import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";
import { Icon } from "./Icons";
import { useTip } from "./Tip";

export const NARROW = 900;

export interface RailTab {
  id: string;
  icon: string;
  label: string;
  /** the tooltip, when more than the label */
  tip?: string;
  count?: number;
  /** greyed (a reason: said in its tooltip); it keeps its tooltip, a click does nothing */
  disabled?: boolean | string;
  /** below the others, after a gap (Help) */
  bottom?: boolean;
  /** a short mark at the tab's corner ("2": the panel of the lower pane; "!": an alert, red); its meaning in `tip` */
  mark?: string;
  /** shown in a second pane (the lower half of the panel): outlined */
  lower?: boolean;
  /** tabs of one group stand together, a rule between groups */
  group?: string | number;
}

/** what a click on a tab says beside the panel it opens: the tab, and Shift (a second pane) */
export interface RailClick {
  tab: string;
  shiftKey: boolean;
}

function Tab(props: { t: RailTab; open: boolean; onClick: (e: MouseEvent) => void }) {
  const { t } = props;
  const off = !!t.disabled;
  const { bind, tip } = useTip(`${t.tip ?? t.label}${typeof t.disabled === "string" ? ` — ${t.disabled}` : ""}`);
  return (
    <button
      role="tab"
      aria-selected={props.open}
      aria-disabled={off || undefined}
      className={`rail-tab${t.lower ? " lower" : ""}`}
      onClick={(e) => !off && props.onClick(e)}
      data-panel={t.id}
      {...bind}
    >
      <Icon name={t.icon} />
      <span className="rail-label">{t.label}</span>
      {t.count !== undefined && t.count > 0 && <span className="rail-count">{t.count > 999 ? "999+" : t.count}</span>}
      {t.mark && <span className={`rail-mark${t.mark === "!" ? " alert" : ""}`}>{t.mark}</span>}
      {tip}
    </button>
  );
}

/**
 * The rail: a tab opens its panel, again closes it (`onOpen(null)`); the second argument says
 * which tab and whether Shift was held (a program with two panes opens the lower one so).
 */
export function Rail(props: { tabs: RailTab[]; open: string | null; onOpen: (id: string | null, click: RailClick) => void; label: string }) {
  const tab = (t: RailTab, i: number, list: RailTab[]) => [
    i > 0 && list[i - 1].group !== t.group ? <span key={`${t.id}.sep`} className="rail-sep" role="separator" /> : null,
    <Tab key={t.id} t={t} open={props.open === t.id} onClick={(e) => props.onOpen(props.open === t.id && !e.shiftKey ? null : t.id, { tab: t.id, shiftKey: e.shiftKey })} />,
  ];
  const top = props.tabs.filter((t) => !t.bottom);
  const bottom = props.tabs.filter((t) => t.bottom);
  return (
    <nav className="rail" role="tablist" aria-label={props.label} aria-orientation="vertical">
      {top.map(tab)}
      <span className="spacer" />
      {bottom.map(tab)}
    </nav>
  );
}

/**
 * What is not the document beside a panel on a narrow window: a touch there leaves the panel
 * open (the bars, the tool's row, the palette, the status bar, a menu, a window, the tooltip,
 * and anything marked `data-keep-panel`).
 */
export const KEEP_PANEL = ".rail, .menubar, .menubar-row, .toolbar, .tool-row, .palette, .status, .status-bar, footer, .menu, .tip, [role=dialog], [role=alertdialog], dialog, [data-keep-panel]";

export function SidePanel(props: {
  id: string;
  title: string;
  actions?: ReactNode;
  width: number;
  defaultWidth: number;
  onWidth: (w: number) => void;
  /** on a narrow window: a touch on the document beside the panel (not on what KEEP_PANEL names) */
  onAway: () => void;
  /** kept mounted but not shown (display: none): its state (a scroll, a list, an editor) stays for when it comes back */
  hidden?: boolean;
  children: ReactNode;
}) {
  const box = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; w: number } | null>(null);
  const { onAway, hidden } = props;
  useEffect(() => {
    if (hidden) return;
    const down = (e: PointerEvent) => {
      if (window.innerWidth >= NARROW) return;
      const t = e.target as HTMLElement;
      if (box.current?.contains(t) || t.closest?.(KEEP_PANEL)) return;
      onAway();
    };
    window.addEventListener("pointerdown", down);
    return () => window.removeEventListener("pointerdown", down);
  }, [onAway, hidden]);
  return (
    <aside ref={box} className="side-panel" style={{ width: props.width, display: hidden ? "none" : undefined }} hidden={hidden} data-panel={props.id} role="tabpanel" aria-label={props.title}>
      <div
        className="handle"
        role="separator"
        aria-orientation="vertical"
        onPointerDown={(e) => {
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = { x: e.clientX, w: props.width };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          props.onWidth(Math.round(Math.max(240, Math.min(window.innerWidth * 0.8, drag.current.w + drag.current.x - e.clientX))));
        }}
        onPointerUp={() => (drag.current = null)}
        onDoubleClick={() => props.onWidth(props.defaultWidth)}
      />
      <div className="panel-head">
        <strong>{props.title}</strong>
        <span className="spacer" />
        {props.actions}
      </div>
      <div className="panel-body">{props.children}</div>
    </aside>
  );
}
