// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// A part of a file served: a browser asks for a film or a sound in parts (Safari plays none
// without them), and a preview for the beginning of a long text.

/** the part a Range header asks for, both ends in it; null: all of the file, "bad": none there is (416) */
export function rangeOf(header: string | undefined, size: number): { start: number; end: number } | null | "bad" {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  // several parts at once are not served: all of it is a right answer to them
  if (!m || (!m[1] && !m[2])) return null;
  const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
  const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  return start > end || start >= size ? "bad" : { start, end };
}
