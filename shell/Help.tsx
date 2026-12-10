// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The manual in the Help panel (docs/manifest-interfejsu.md, chapters 5 and 8), from SELtrace's
// (gui/src/Help.tsx) and GED View's: the program's docs/*.md drawn from their Markdown here, with
// the screenshots its script makes. Links to the manual's own sections scroll the panel (written
// with the Polish letters or without them), links to another of its documents open that one; the
// Markdown kept to what the manuals use (headings, paragraphs, nested lists with code in them,
// tables, code, images, an HTML <img>, rules).

import { Fragment, type ReactNode, useEffect, useMemo, useRef, useState } from "react";

/** the address of an image of the manual, by its path in the Markdown */
export type ImageUrl = (src: string) => string | undefined;
/** the size of an image (its file's pixels), when known: its room is kept before it loads */
export type ImageSize = (src: string) => { width: number; height: number } | undefined;

/** The anchor of a heading as GitHub makes it: lower case, spaces to dashes, punctuation away (the letters kept: "skróty-klawiszowe"). */
export function slug(text: string): string {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[`*]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

/** an anchor without its diacritics ("krok-6-zapis-pinów" → "krok-6-zapis-pinow"): how many tools write them */
export function plainSlug(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L");
}

export interface MarkdownOptions {
  /** whether a link to another file ("baza-danych.md#osoby") is a document the panel opens */
  isDoc?: (file: string) => boolean;
  /** opens it (at its section) */
  open?: (file: string, anchor?: string) => void;
  imageSize?: ImageSize;
}

interface Ctx {
  go: (anchor: string) => void;
  imageUrl: ImageUrl;
  opts: MarkdownOptions;
}

const attr = (tag: string, name: string) => new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i").exec(tag)?.slice(2).find((v) => v !== undefined);

function image(src: string, alt: string, key: string, c: Ctx, html: boolean): ReactNode {
  const url = c.imageUrl(src);
  // an HTML image the manual cannot show (a logo of the README's) is left out; a Markdown one says its name
  if (!url) return html ? null : <em key={key}>[{alt}]</em>;
  const size = c.opts.imageSize?.(src);
  return <img key={key} src={url} alt={alt} loading="lazy" width={size?.width} height={size?.height} />;
}

function inline(text: string, key: string, c: Ctx): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(!\[([^\]]*)\]\(([^)\s]+)\))|(\[([^\]]+)\]\(([^)\s]+)\))|(`([^`]+)`)|(\*\*([^*]+)\*\*)|(\*([^*\s][^*]*)\*)|(<img\s[^>]*>)/gi;
  let last = 0;
  let m: RegExpExecArray | null;
  let n = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const k = `${key}.${n++}`;
    if (m[1]) out.push(image(m[3], m[2], k, c, false));
    else if (m[4]) {
      const href = m[6];
      const [file, hash] = href.split("#");
      if (!file && hash !== undefined)
        out.push(
          <a key={k} href={href} onClick={(e) => (e.preventDefault(), c.go(hash))}>
            {inline(m[5], k, c)}
          </a>,
        );
      else if (/^(https?:|mailto:)/.test(href))
        out.push(
          <a key={k} href={href} target="_blank" rel="noreferrer">
            {inline(m[5], k, c)}
          </a>,
        );
      else if (c.opts.open && c.opts.isDoc?.(file))
        out.push(
          <a key={k} href={href} onClick={(e) => (e.preventDefault(), c.opts.open!(file, hash))}>
            {inline(m[5], k, c)}
          </a>,
        );
      else out.push(<span key={k}>{inline(m[5], k, c)}</span>);
    } else if (m[7]) out.push(<code key={k}>{m[8]}</code>);
    else if (m[9]) out.push(<strong key={k}>{inline(m[10], k, c)}</strong>);
    else if (m[11]) out.push(<em key={k}>{inline(m[12], k, c)}</em>);
    else if (m[13]) out.push(image(attr(m[13], "src") ?? "", attr(m[13], "alt") ?? "", k, c, true));
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

interface ListItem {
  text: string;
  /** blocks of code under it */
  code: string[];
  sub: { ordered: boolean; items: ListItem[] } | null;
}

const BULLET = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const isOrdered = (marker: string) => /\d/.test(marker);

/**
 * The blocks of the Markdown: headings, paragraphs, lists (nested by their indent, a line or a
 * block of code indented under an item going on with it), tables, code, images, rules. The
 * headings get `help-<slug>` ids (a second one of the same name `-1`, as GitHub).
 */
export function renderMarkdown(md: string, go: (anchor: string) => void, imageUrl: ImageUrl = () => undefined, opts: MarkdownOptions = {}): ReactNode[] {
  const c: Ctx = { go, imageUrl, opts };
  const lines = md.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  const seen = new Map<string, number>();
  let i = 0;
  const cells = (row: string) =>
    row
      .trim()
      .replace(/^\|/, "")
      .replace(/\|$/, "")
      .split(/(?<!\\)\|/)
      .map((x) => x.trim().replace(/\\\|/g, "|"));
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${i}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.trim().startsWith("```")) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith("```"); i++) body.push(lines[i]);
      i++;
      out.push(<pre key={key}>{body.join("\n")}</pre>);
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) {
      const level = h[1].length;
      const Tag = `h${Math.min(level + 1, 6)}` as "h2";
      let id = slug(h[2]);
      const n = seen.get(id) ?? 0;
      seen.set(id, n + 1);
      if (n) id = `${id}-${n}`;
      out.push(
        <Tag key={key} id={`help-${id}`}>
          {inline(h[2], key, c)}
        </Tag>,
      );
      i++;
      continue;
    }
    if (/^\s*(---+|\*\*\*+|___+)\s*$/.test(line)) {
      out.push(<hr key={key} />);
      i++;
      continue;
    }
    if (line.trim().startsWith("|") && i + 1 < lines.length && /^[\s|:-]+$/.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      const head = cells(line);
      const rows: string[][] = [];
      for (i += 2; i < lines.length && lines[i].trim().startsWith("|"); i++) rows.push(cells(lines[i]));
      out.push(
        <table key={key}>
          <thead>
            <tr>
              {head.map((x, k) => (
                <th key={k}>{inline(x, `${key}h${k}`, c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, n) => (
              <tr key={n}>
                {r.map((x, k) => (
                  <td key={k}>{inline(x, `${key}r${n}c${k}`, c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    if (BULLET.test(line)) {
      const first = BULLET.exec(line)!;
      const root = { ordered: isOrdered(first[2]), items: [] as ListItem[] };
      // the open lists, by the indent of their items
      const stack: { indent: number; list: typeof root }[] = [{ indent: first[1].length, list: root }];
      let last: ListItem | null = null;
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) {
          // an empty line between items (or before an indented line of one) does not end the list
          let j = i + 1;
          while (j < lines.length && !lines[j].trim()) j++;
          const next = lines[j] ?? "";
          if (j < lines.length && (BULLET.test(next) ? /^\s*/.exec(next)![0].length >= stack[0].indent : /^\s{2,}\S/.test(next))) {
            i = j;
            continue;
          }
          break;
        }
        const b = BULLET.exec(l);
        if (b) {
          const indent = b[1].length;
          while (stack.length > 1 && indent < stack[stack.length - 1].indent) stack.pop();
          let top = stack[stack.length - 1];
          if (indent > top.indent && last) {
            last.sub ??= { ordered: isOrdered(b[2]), items: [] };
            stack.push({ indent, list: last.sub });
            top = stack[stack.length - 1];
          } else if (indent < top.indent) {
            // less indented than the first item: the list's own level
            top.indent = indent;
          }
          last = { text: b[3], code: [], sub: null };
          top.list.items.push(last);
        } else if (last && /^\s+\S/.test(l)) {
          if (l.trim().startsWith("```")) {
            const pad = /^\s*/.exec(l)![0].length;
            const body: string[] = [];
            for (i++; i < lines.length && !lines[i].trim().startsWith("```"); i++) body.push(lines[i].slice(Math.min(pad, /^\s*/.exec(lines[i])![0].length)));
            last.code.push(body.join("\n"));
          } else last.text += " " + l.trim();
        } else break;
        i++;
      }
      const draw = (list: typeof root, k: string): ReactNode => {
        const List = list.ordered ? "ol" : "ul";
        return (
          <List key={k}>
            {list.items.map((it, n) => (
              <li key={n}>
                {inline(it.text, `${k}i${n}`, c)}
                {it.code.map((x, j) => (
                  <pre key={`c${j}`}>{x}</pre>
                ))}
                {it.sub && draw(it.sub, `${k}i${n}s`)}
              </li>
            ))}
          </List>
        );
      };
      out.push(<Fragment key={key}>{draw(root, key)}</Fragment>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*```|\s*\|)/.test(lines[i]) && !(para.length && BULLET.test(lines[i]))) para.push(lines[i++].trim());
    if (!para.length) {
      out.push(<p key={key}>{inline(line, key, c)}</p>);
      i++;
      continue;
    }
    const text = para.join(" ");
    // a paragraph of one image only: a figure (an HTML image the manual cannot show: nothing)
    if (/^(!\[[^\]]*\]\([^)\s]+\)|<img\s[^>]*>)$/i.test(text)) {
      const body = inline(text, key, c).filter(Boolean);
      if (body.length) out.push(<figure key={key}>{body}</figure>);
    } else out.push(<p key={key}>{inline(text, key, c)}</p>);
  }
  return out;
}

/** how long the panel keeps a section in view while the images above it load */
const KEEP_MS = 5000;

/**
 * What scrolls the manual: the nearest of the element and those around it whose `overflow-y` is
 * auto or scroll (shell's `.panel-body`, a program's own box), else the page's.
 */
export function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let x: HTMLElement | null = el; x; x = x.parentElement) {
    const o = getComputedStyle(x).overflowY;
    if (o === "auto" || o === "scroll" || o === "overlay") return x;
  }
  return (document.scrollingElement as HTMLElement | null) ?? null;
}

/**
 * The manual in the Help panel: its Markdown (`md`, or `docs[doc]`: the documents by their file
 * name, "podrecznik.md" → its Markdown), its images by their path from docs/ ("img/en/x.png");
 * `anchor` scrolls to a section (Help › Shortcuts), again whenever `at` changes, and again as the
 * images above it load (they have no height before: `imageSize` keeps their room) until the
 * reader scrolls, touches or types, or 5 s. Another document without an anchor: from its top. What
 * scrolls is the nearest box around the manual that scrolls (`scrollerOf`), or `scroller`. A link
 * to another of `docs` opens it: `onDoc(name, anchor)` when given (the program keeps which is
 * open), else the panel itself.
 */
export function HelpPanel(props: {
  md?: string;
  docs?: Record<string, string>;
  doc?: string;
  onDoc?: (doc: string, anchor?: string) => void;
  imageUrl?: ImageUrl;
  imageSize?: ImageSize;
  lang: string;
  anchor?: string;
  at?: number;
  /** what scrolls the manual, when not the nearest box around it that scrolls */
  scroller?: () => HTMLElement | null;
}) {
  const box = useRef<HTMLDivElement>(null);
  const names = props.docs ? Object.keys(props.docs) : [];
  const [own, setOwn] = useState<{ doc?: string; anchor?: string; n: number }>({ n: 0 });
  const doc = props.onDoc ? props.doc : (own.doc ?? props.doc);
  const md = props.docs && doc !== undefined ? (props.docs[doc] ?? "") : (props.md ?? (props.docs ? (props.docs[names[0]] ?? "") : ""));
  const anchor = props.onDoc || own.n === 0 ? props.anchor : own.anchor;
  const find = (a: string): Element | null => {
    const el = box.current;
    if (!el) return null;
    let want = a;
    try {
      want = decodeURIComponent(a);
    } catch {
      // as written
    }
    want = want.toLowerCase();
    const exact = el.querySelector(`#${CSS.escape(`help-${want}`)}`);
    if (exact) return exact;
    const plain = plainSlug(want);
    return Array.from(el.querySelectorAll("[id^=help-]")).find((h) => plainSlug(h.id.slice(5)) === plain) ?? null;
  };
  const go = (a: string) => find(a)?.scrollIntoView({ block: "start" });
  const openDoc = (file: string, a?: string) => {
    const name = file.replace(/^.*\//, "");
    if (props.onDoc) props.onDoc(name, a);
    else setOwn((o) => ({ doc: name, anchor: a, n: o.n + 1 }));
  };
  const openRef = useRef(openDoc);
  openRef.current = openDoc;
  // the program asks for a section again (Help › Shortcuts): its document, not the one a link opened
  useEffect(() => setOwn((o) => (o.n ? { n: 0 } : o)), [props.at]);
  const blocks = useMemo(
    () => renderMarkdown(md, go, props.imageUrl, { isDoc: (f) => !!props.docs && f.replace(/^.*\//, "") in props.docs, open: (f, a) => openRef.current(f, a), imageSize: props.imageSize }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [md, props.imageUrl, props.imageSize, props.docs],
  );
  const at = `${props.at ?? 0}.${own.n}`;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    if (!anchor) {
      // another document: from its top
      if (props.docs) (props.scroller?.() ?? scrollerOf(el))?.scrollTo?.({ top: 0 });
      return;
    }
    go(anchor);
    // the images above it load after the jump and push it down: again on each, until the reader moves
    let keep = true;
    const stop = () => void (keep = false);
    const again = (e: Event) => {
      if (keep && (e.target as HTMLElement).tagName === "IMG") go(anchor);
    };
    const reader = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const scroller = props.scroller?.() ?? scrollerOf(el) ?? el;
    el.addEventListener("load", again, true);
    for (const r of reader) scroller.addEventListener(r, stop, { passive: true });
    const t = window.setTimeout(stop, KEEP_MS);
    return () => {
      el.removeEventListener("load", again, true);
      for (const r of reader) scroller.removeEventListener(r, stop);
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [anchor, at, md]);
  return (
    <div className="help" ref={box} data-lang={props.lang} data-doc={doc}>
      {blocks}
    </div>
  );
}

/**
 * The switch of the documents of the Help panel, for its head (`SidePanel` `actions`): one
 * button per document, the open one pressed.
 */
export function HelpDocs(props: { docs: { name: string; label: string }[]; doc: string; onDoc: (doc: string) => void; label: string }) {
  return (
    <span className="seg help-docs" role="group" aria-label={props.label}>
      {props.docs.map((d) => (
        <button key={d.name} className={`tool labelled${d.name === props.doc ? " on" : ""}`} aria-pressed={d.name === props.doc} onClick={() => props.onDoc(d.name)} data-doc={d.name}>
          {d.label}
        </button>
      ))}
    </span>
  );
}
