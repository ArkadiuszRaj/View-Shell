// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The drawing of a text (a Markdown) that goes with the text edited beside it. Each block of the
// drawing has a mark before it, <span data-line="n">, the line of the text it is written at.

/** what is asked of the editor (CodeMirror's EditorView has all of it) */
export interface TextView {
  scrollDOM: HTMLElement;
  documentPadding: { top: number };
  lineBlockAtHeight: (y: number) => { from: number };
  state: { doc: { lines: number; lineAt: (pos: number) => { number: number } } };
}

/** where the drawing is scrolled to, for a line at the top of the text; `marks` in the order of their lines */
export function placeOf(marks: { line: number; y: number }[], line: number, end: { line: number; y: number }): number {
  const i = marks.filter((m) => m.line <= line).length - 1;
  if (i < 0) return 0;
  const [a, b] = [marks[i], marks[i + 1] ?? end];
  return a.y + (b.y - a.y) * Math.min(1, (line - a.line) / Math.max(1, b.line - a.line));
}

/** `page`: what scrolls the drawing, an element or the scrollingElement of a frame's document */
export function followText(page: Element, view: TextView): void {
  const { scrollTop: top, clientHeight, scrollHeight } = view.scrollDOM;
  if (top <= 0) return void (page.scrollTop = 0);
  if (top + clientHeight >= scrollHeight - 2) return void (page.scrollTop = page.scrollHeight);
  const { doc } = view.state;
  const line = doc.lineAt(view.lineBlockAtHeight(top - view.documentPadding.top).from).number;
  // the root of a document moves with its scroll, an element that scrolls stays
  const zero = page === page.ownerDocument.scrollingElement ? 0 : page.getBoundingClientRect().top;
  const marks = [...page.querySelectorAll<HTMLElement>("[data-line]")].map((m) => ({ line: Number(m.dataset.line), y: m.getBoundingClientRect().top - zero + page.scrollTop }));
  page.scrollTop = placeOf(marks, line, { line: doc.lines + 1, y: page.scrollHeight });
}
