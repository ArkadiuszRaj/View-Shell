// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The manual's Markdown: the anchors (with the Polish letters and without), nested lists with
// code in them, an HTML <img>, links to another document.

import { Fragment, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { type MarkdownOptions, plainSlug, renderMarkdown, scrollerOf, slug } from "./Help";

const html = (md: string, imageUrl = (s: string) => (s.startsWith("img/") ? `/x/${s}` : undefined), opts: MarkdownOptions = {}) =>
  renderToStaticMarkup(createElement(Fragment, null, ...renderMarkdown(md, () => {}, imageUrl, opts)));

describe("the anchors of the headings", () => {
  it("are GitHub's, the Polish letters kept", () => {
    expect(slug("Skróty klawiszowe")).toBe("skróty-klawiszowe");
    expect(slug("Krok 6: zapis pinów")).toBe("krok-6-zapis-pinów");
    expect(slug("`file.open` and **more**")).toBe("fileopen-and-more");
    expect(slug("snake_case (A/B)")).toBe("snake_case-ab");
    expect(slug("[Link](x.md) here")).toBe("link-here");
  });
  it("and without them, as other tools write the links", () => {
    expect(plainSlug(slug("Krok 6: zapis pinów"))).toBe("krok-6-zapis-pinow");
    expect(plainSlug("łódź-żółć")).toBe("lodz-zolc");
  });
  it("a second heading of the same name gets -1", () => {
    const out = html("## Notes\n\ntext\n\n## Notes\n");
    expect(out).toContain('id="help-notes"');
    expect(out).toContain('id="help-notes-1"');
  });
});

describe("the lists", () => {
  it("nest by their indent, each its own kind", () => {
    const out = html("1. one\n   - a\n   - b\n2. two\n\n3. three\n");
    expect(out).toBe("<ol><li>one<ul><li>a</li><li>b</li></ul></li><li>two</li><li>three</li></ol>");
  });
  it("keep an indented first item (it lost the list: items[-1])", () => {
    expect(html("  - first\n  - second\n")).toBe("<ul><li>first</li><li>second</li></ul>");
    expect(html("  - first\n    - under\n  - second\n")).toBe("<ul><li>first<ul><li>under</li></ul></li><li>second</li></ul>");
  });
  it("take a line and a block of code indented under an item", () => {
    const out = html("- run it:\n  in a terminal\n\n  ```\n  npm test\n  ```\n- done\n");
    expect(out).toBe("<ul><li>run it: in a terminal<pre>npm test</pre></li><li>done</li></ul>");
  });
  it("end at a paragraph", () => {
    expect(html("- a\n\nText.\n")).toBe("<ul><li>a</li></ul><p>Text.</p>");
  });
});

describe("images and links", () => {
  it("an HTML <img> is an image; one the manual cannot show is left out", () => {
    expect(html('<img src="img/logo.png" alt="Logo" width="374">')).toBe('<figure><img src="/x/img/logo.png" alt="Logo" loading="lazy"/></figure>');
    expect(html('<img src="logo.svg" alt="Logo">\n\nText')).toBe("<p>Text</p>");
    expect(html('- the menu:\n  <img src="img/menu.png" alt="Menu">\n')).toContain('<li>the menu: <img src="/x/img/menu.png" alt="Menu" loading="lazy"/></li>');
    expect(html("![Shot](img/a.png)")).toBe('<figure><img src="/x/img/a.png" alt="Shot" loading="lazy"/></figure>');
    expect(html("![Gone](other/a.png)")).toBe("<figure><em>[Gone]</em></figure>");
  });
  it("keeps the room of an image whose size is known", () => {
    expect(html("![Shot](img/a.png)", undefined, { imageSize: () => ({ width: 900, height: 600 }) })).toContain('width="900" height="600"');
  });
  it("a link to another document is a link when the panel opens it, else its text", () => {
    const docs = new Set(["baza-danych.md"]);
    const opts: MarkdownOptions = { isDoc: (f) => docs.has(f), open: () => {} };
    expect(html("[the database](baza-danych.md#osoby)", undefined, opts)).toBe('<p><a href="baza-danych.md#osoby">the database</a></p>');
    expect(html("[the code](../src/x.ts)", undefined, opts)).toBe("<p><span>the code</span></p>");
    expect(html("[a section](#krok-6-zapis-pinow)")).toBe('<p><a href="#krok-6-zapis-pinow">a section</a></p>');
    expect(html("[web](https://example.org)")).toBe('<p><a href="https://example.org" target="_blank" rel="noreferrer">web</a></p>');
  });
});

describe("what scrolls the manual", () => {
  const g = globalThis as { getComputedStyle?: unknown; document?: unknown };
  afterEach(() => {
    delete g.getComputedStyle;
    delete g.document;
  });
  /** a chain of boxes, the manual first, each with its overflow */
  const chain = (...overflows: string[]) => {
    let parent: unknown = null;
    const boxes = overflows
      .slice()
      .reverse()
      .map((o, i) => (parent = { name: `box${overflows.length - 1 - i}`, overflowY: o, parentElement: parent }))
      .reverse();
    g.getComputedStyle = (x: { overflowY: string }) => ({ overflowY: x.overflowY });
    g.document = { scrollingElement: { name: "page" } };
    return boxes[0] as unknown as HTMLElement;
  };
  it("is the nearest box around it that scrolls, not one that is cut or stays", () => {
    // GED View: .help-body scrolls, the .panel-body around it stays (hidden)
    expect((scrollerOf(chain("visible", "auto", "hidden", "visible")) as unknown as { name: string }).name).toBe("box1");
    // shell's own: .panel-body
    expect((scrollerOf(chain("visible", "visible", "scroll")) as unknown as { name: string }).name).toBe("box2");
    expect((scrollerOf(chain("visible", "hidden")) as unknown as { name: string }).name).toBe("page");
  });
});
