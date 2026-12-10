// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The family's icons (docs/manifest-interfejsu.md, chapter 6): drawn here, 24 x 24, in the text
// colour, the same picture for the same command in every program. From SELtrace (gui/src/Icons.tsx);
// a program adds its own with `extraIcons`.

import type { ReactNode } from "react";

const P: Record<string, ReactNode> = {
  refresh: <path d="M20 12a8 8 0 11-2.3-5.6M20 4v5h-5" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5v.5" />
    </>
  ),
  keyboard: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M7 10h0M11 10h0M15 10h0M7 14h10" />
    </>
  ),
  new: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4M12 11v6M9 14h6" />
    </>
  ),
  open: <path d="M3 19V5h6l2 2h9v3M3 19l3-9h15l-3 9z" />,
  save: (
    <>
      <path d="M5 4h12l3 3v13H5z" />
      <path d="M8 4v5h8V4M8 20v-6h9v6" />
    </>
  ),
  undo: <path d="M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-3" />,
  redo: <path d="M15 7l5 5-5 5M20 12H9a5 5 0 000 10h3" />,
  zoomIn: (
    <>
      <circle cx="10" cy="10" r="6" />
      <path d="M15 15l6 6M7 10h6M10 7v6" />
    </>
  ),
  zoomOut: (
    <>
      <circle cx="10" cy="10" r="6" />
      <path d="M15 15l6 6M7 10h6" />
    </>
  ),
  fit: <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M8 8h8v8H8z" />,
  board: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1" />
      <path d="M7 9h5l3 3h3M7 15h4" />
      <circle cx="7" cy="9" r="1" />
      <circle cx="7" cy="15" r="1" />
    </>
  ),
  split: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="1" />
      <path d="M12 5v14" />
    </>
  ),
  schematic: <path d="M2 12h4l1.5-4 3 8 3-8 3 8 1.5-4h4" />,
  cube: (
    <>
      <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z" />
      <path d="M4 7.5l8 4.5 8-4.5M12 12v9" />
    </>
  ),
  flip: <path d="M12 3v18M9 6L3 18h6zM15 6l6 12h-6z" />,
  route: (
    <>
      <circle cx="5" cy="18" r="2" />
      <circle cx="19" cy="6" r="2" />
      <path d="M7 18h5l7-7V8" />
    </>
  ),
  pair: (
    <>
      <path d="M3 9h7l4-4h7M3 15h9l4-4h5" />
    </>
  ),
  via: (
    <>
      <circle cx="12" cy="12" r="7" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  zone: (
    <>
      <path d="M4 4h16v16H4z" />
      <path d="M4 10l6-6M4 16L16 4M8 20L20 8M14 20l6-6" />
    </>
  ),
  drag: <path d="M4 16h5l4-8h7M17 5l3 3-3 3" />,
  tune: <path d="M2 14h3V8h3v8h3V8h3v8h3V8h3v6h2" />,
  shove: <path d="M3 8h8M3 16h8M13 4c3 2 3 6 0 8s-3 6 0 8M17 4v16" />,
  drc: (
    <>
      <rect x="3" y="5" width="12" height="14" rx="1" />
      <path d="M14 15l3 3 5-7" />
    </>
  ),
  erc: (
    <>
      <path d="M2 10h3l1.5-3 3 6 3-6L14 10h2" />
      <path d="M13 17l3 3 6-8" />
    </>
  ),
  emc: (
    <>
      <path d="M3 12a9 9 0 0118 0M6.5 12a5.5 5.5 0 0111 0M10 12a2 2 0 014 0" />
      <path d="M12 12v9" />
    </>
  ),
  outputs: <path d="M5 3h10l4 4v14H5zM9 13l3 3 3-3M12 8v8" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" />
    </>
  ),
  select: <path d="M5 3l14 8-6 1.5L10 19z" />,
  symbol: (
    <>
      <rect x="7" y="5" width="10" height="14" />
      <path d="M3 9h4M3 15h4M17 9h4M17 15h4" />
    </>
  ),
  power: <path d="M12 21V9M6 9h12M12 3v3" />,
  wire: (
    <>
      <path d="M4 18h8V6h8" />
      <circle cx="12" cy="18" r="1.5" />
    </>
  ),
  bus: <path d="M4 18h8V6h8" strokeWidth="4" />,
  label: <path d="M3 8h13l5 4-5 4H3z" />,
  noconnect: <path d="M6 6l12 12M18 6L6 18" />,
  sheet: (
    <>
      <rect x="4" y="4" width="16" height="16" />
      <path d="M4 9h4M4 14h4M20 12h-4" />
    </>
  ),
  text: <path d="M5 5h14M12 5v15M9 20h6" />,
  move: <path d="M12 2v20M2 12h20M12 2l-3 3M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3" />,
  rotate: <path d="M20 12a8 8 0 11-3-6.2M20 3v5h-5" />,
  delete: <path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6" />,
  fields: (
    <>
      <rect x="3" y="9" width="7" height="10" />
      <path d="M13 8h8M13 12h6M13 16h8" />
    </>
  ),
  annotate: <path d="M4 6h3M4 12h3M4 18h3M10 6h10M10 12h10M10 18h10" />,
  measure: <path d="M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2" />,
  fill: <path d="M4 20h16M6 16l6-12 6 12z" />,
  layers: <path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5" />,
  bom: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  cart: (
    <>
      <path d="M3 4h2l2.5 11h11L21 8H6.2" />
      <circle cx="9" cy="19" r="1.5" />
      <circle cx="17" cy="19" r="1.5" />
    </>
  ),
  chart: <path d="M4 20V4M4 20h16M7 16l4-5 3 3 5-7" />,
  eye: (
    <>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 015 0c0 2-2.5 2-2.5 4M12 17h.01" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5L21 21" />
    </>
  ),
  hand: <path d="M8 13V5.5a1.5 1.5 0 013 0V11M11 10.5V4a1.5 1.5 0 013 0v7M14 10.5V5.5a1.5 1.5 0 013 0V13M17 11a1.5 1.5 0 013 0v3a7 7 0 01-7 7h-1a6 6 0 01-5-2.7L4.3 14a1.5 1.5 0 012.5-1.6L8 14" />,
  addsel: (
    <>
      <path d="M4 3l11 6.3-4.7 1.2L8 16z" />
      <path d="M18 14v7M14.5 17.5h7" />
    </>
  ),
  sync: <path d="M4 10a8 8 0 0114-4l2 2M20 14a8 8 0 01-14 4l-2-2M20 4v4h-4M4 20v-4h4" />,
};

/** a program's own icons, besides the family's */
export function extraIcons(more: Record<string, ReactNode>): void {
  Object.assign(P, more);
}

export function Icon(props: { name: string; size?: number }) {
  const s = props.size ?? 18;
  return (
    <svg
      className="icon"
      width={s}
      height={s}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-icon={props.name}
    >
      {P[props.name] ?? <circle cx="12" cy="12" r="6" />}
    </svg>
  );
}
