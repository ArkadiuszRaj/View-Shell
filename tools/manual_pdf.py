#!/usr/bin/env python3
"""The manual of a program as a PDF made to be read and printed (docs/podrecznik.md, docs/manual.md).

    manual_pdf.py ROOT --lang pl|en [--config FILE.json] [--version X.Y] [--output FILE.pdf]
                  [--html FILE.html] [--check]
    manual_pdf.py ROOT --all [--outdir DIR] [--config FILE.json] [--version X.Y] [--check]
                  (every language of the config, each into DIR/<file>.pdf: what a release
                  publishes, src/view-shell/tools/mk_release.sh makes them so)

What the PDF has over the Markdown file: a cover with the version, a table of contents with
page numbers, numbered chapters and figures, a running head with the chapter, page numbers,
page references after links inside the manual, PDF bookmarks and document properties.

What is the program's comes from its config, ROOT/docs/manual-pdf.json unless --config says
otherwise (the words of the PDF itself, "Spis treści", "Rys.", "s.", are the tool's):

    {
      "name": "FITS View",                    the running head, the cover, the keywords
      "author": "…",                          the Author of the PDF's properties
      "keywords": "FITS, astronomy",          optional, after the name
      "logo": "packaging/app.svg",            optional, from ROOT: the cover's picture (PNG, SVG)
      "logo_width": "40mm",                   optional (96mm)
      "window_px": 1360,                      optional: a screenshot this wide takes the width
                                              of the text (1280)
      "links": {"manual.md": "https://…"},    optional: where a link to a file of the manual's
                                              folder goes in the PDF (else it is a problem)
      "pl": {"source": "docs/podrecznik.md",  the manual of the language
             "file": "App-podrecznik",        the default output: artefacts/<file>-<version>.pdf
             "subtitle": "Podręcznik użytkownika",
             "lead": "…",                     the line under it on the cover
             "subject": "…"},                 the Subject of the PDF's properties
      "en": {…}
    }

The version on the cover is the one given (--version; the program's Makefile takes it from
git, its release script from the tag it releases); "dev" without it.

--check only reads the manual and tells what would make a poor PDF (a link to a heading that
is not there, a picture that is not there); it needs neither WeasyPrint nor fonts.

Needs python3-markdown; WeasyPrint for the PDF itself. Both only make the file: nothing of
them goes into the program. The shared copy of the View family (View-Shell/tools), from
SELtrace's tools/manual_pdf.py.
"""
import argparse
import html
import json
import re
import subprocess
import sys
from pathlib import Path

import markdown
from markdown.extensions.toc import slugify_unicode

# the words of the PDF itself, whatever the program
WORDS = {
    "pl": {"version": "Wersja", "contents": "Spis treści", "figure": "Rys.", "page": "s.", "figures": "Spis rysunków"},
    "en": {"version": "Version", "contents": "Contents", "figure": "Fig.", "page": "p.", "figures": "List of figures"},
}
LANG_KEYS = ("source", "file", "subtitle", "lead", "subject")


def load_config(root: Path, path: str | None) -> dict:
    """The program's texts, checked: a missing key is told here, not as a KeyError later."""
    file = Path(path) if path else root / "docs" / "manual-pdf.json"
    try:
        config = json.loads(file.read_text(encoding="utf-8"))
    except OSError as e:
        raise SystemExit(f"{file}: {e.strerror} (the config of the manual's PDF)")
    except json.JSONDecodeError as e:
        raise SystemExit(f"{file}: not JSON: {e}")
    missing = [k for k in ("name", "author") if not config.get(k)]
    for lang in WORDS:
        if lang in config:
            missing += [f"{lang}.{k}" for k in LANG_KEYS if not config[lang].get(k)]
    if missing:
        raise SystemExit(f"{file}: missing {', '.join(missing)}")
    if "@" in config["author"]:
        raise SystemExit(f"{file}: the author is a name, not an e-mail address")
    return config


CSS = """
@page {
  size: A4;
  margin: 22mm 18mm 20mm 22mm;
  @top-left { content: "%(name)s"; font: 600 8pt "Liberation Sans", "DejaVu Sans", sans-serif; color: #5a6470; }
  @top-right { content: string(chapter); font: 8pt "Liberation Sans", "DejaVu Sans", sans-serif; color: #5a6470; }
  @bottom-center { content: counter(page); font: 9pt "Liberation Sans", "DejaVu Sans", sans-serif; color: #333; }
  @bottom-right { content: "%(footer)s"; font: 8pt "Liberation Sans", "DejaVu Sans", sans-serif; color: #8a929c; }
}
@page :first { margin: 0; @top-left { content: none } @top-right { content: none } @bottom-center { content: none } @bottom-right { content: none } }
@page front { @top-right { content: none } }

html { font: 10pt/1.42 "Liberation Sans", "DejaVu Sans", sans-serif; color: #16191d; hyphens: auto; }
body { margin: 0; }
p, li { text-align: left; orphans: 2; widows: 2; }
p { margin: 0 0 6pt; }
ul, ol { margin: 0 0 6pt; padding-left: 16pt; }
li { margin: 0 0 2pt; }
li > ul, li > ol { margin-top: 2pt; }
strong { font-weight: 700; }
a { color: #1b5fa8; text-decoration: none; }
a.internal::after { content: " (%(page)s\\A0" target-counter(attr(href), page) ")"; color: #5a6470; font-size: 8.5pt; }

/* cover */
.cover { page: auto; height: 297mm; box-sizing: border-box; padding: 70mm 26mm 0 30mm; break-after: page; position: relative; }
.cover img { width: %(logo_width)s; }
.cover .name { font-size: 15pt; font-weight: 700; color: #1b5fa8; margin: 8mm 0 0; }
.cover .rule { width: 34mm; height: 1.4mm; background: #1b5fa8; margin: 16mm 0 9mm; }
.cover h1 { font-size: 30pt; line-height: 1.15; margin: 0 0 5mm; font-weight: 700; string-set: none; }
.cover .lead { font-size: 13pt; color: #40474f; margin: 0; }
.cover .meta { position: absolute; left: 30mm; bottom: 28mm; font-size: 10pt; color: #40474f; line-height: 1.6; }

/* contents */
.front { page: front; break-after: page; }
.front h2 { font-size: 18pt; margin: 0 0 8mm; }
.toc, .toc ul { list-style: none; margin: 0; padding: 0; }
.toc > li { margin: 5pt 0 0; font-weight: 700; break-inside: avoid; }
.toc > li > ul { font-weight: 400; margin: 2pt 0 0 14pt; font-size: 9.5pt; }
.toc li > a { color: inherit; display: block; }
.toc a::after { content: leader(dotted) " " target-counter(attr(href), page); font-weight: 400; }
.toc .n { display: inline-block; min-width: 20pt; }
.toc ul .n { min-width: 26pt; }
.figures { list-style: none; margin: 0; padding: 0; font-size: 9.5pt; }
.figures li { margin: 0 0 3pt; }
.figures a { color: inherit; display: block; }
.figures a::after { content: leader(dotted) " " target-counter(attr(href), page); }
.figures .n { display: inline-block; min-width: 42pt; }

/* headings */
h2 { font-size: 17pt; line-height: 1.2; margin: 11mm 0 4mm; padding-bottom: 2mm; border-bottom: 0.5mm solid #1b5fa8; break-after: avoid; string-set: chapter content(); bookmark-level: 1; }
.intro { font-size: 10.5pt; }
.intro + h2 { margin-top: 8mm; }
.back h2 { break-before: page; margin-top: 0; }
h3 { font-size: 12.5pt; margin: 6mm 0 2.5mm; break-after: avoid; bookmark-level: 2; }
h4 { font-size: 10.5pt; margin: 4mm 0 2mm; break-after: avoid; bookmark-level: 3; }
h2 .n, h3 .n, h4 .n { color: #1b5fa8; margin-right: 0.25em; }

/* code */
code { font: 8.6pt "DejaVu Sans Mono", "Liberation Mono", monospace; background: #eef1f4; padding: 0.4pt 2pt; border-radius: 1.5pt; hyphens: none; overflow-wrap: anywhere; }
pre { background: #f3f5f7; border-left: 1mm solid #b8c2cc; padding: 6pt 8pt; margin: 0 0 7pt; break-inside: avoid; white-space: pre-wrap; overflow-wrap: anywhere; }
pre code { background: none; padding: 0; font-size: 8pt; line-height: 1.35; }

/* tables */
table { border-collapse: collapse; width: 100%%; margin: 2pt 0 8pt; font-size: 8.8pt; line-height: 1.32; }
thead { display: table-header-group; }
th { text-align: left; background: #e6ebf0; border-bottom: 0.3mm solid #8a96a3; padding: 3pt 5pt; }
td { border-bottom: 0.15mm solid #cbd2d9; padding: 2.5pt 5pt; vertical-align: top; hyphens: manual; overflow-wrap: break-word; }
tr { break-inside: avoid; }
td code, th code { font-size: 8pt; }

/* figures */
figure { margin: 4mm 0 5mm; text-align: center; break-inside: avoid; }
figure img { max-width: 100%%; max-height: 108mm; object-fit: contain; border: 0.2mm solid #b8c2cc; }
figure.tall img { max-height: 125mm; }
figcaption { font-size: 8.6pt; color: #40474f; margin-top: 2mm; }
figcaption b { color: #16191d; }
"""


def date_of(root: Path, source: str) -> str:
    """The day the manual last changed (from git), so the same source gives the same file."""
    try:
        out = subprocess.run(["git", "-C", str(root), "log", "-1", "--format=%cs", "--", source],
                             capture_output=True, text=True, check=True).stdout.strip()
        return out
    except (OSError, subprocess.CalledProcessError):
        return ""


def image_size(path: Path):
    with path.open("rb") as f:
        head = f.read(24)
    if head[:8] != b"\x89PNG\r\n\x1a\n":
        return None
    return int.from_bytes(head[16:20], "big"), int.from_bytes(head[20:24], "big")


def build(root: Path, lang: str, config: dict, version: str):
    """The manual as one HTML document, with the problems found on the way."""
    t = {**WORDS[lang], **config[lang]}
    name = config["name"]
    source = root / t["source"]
    text = source.read_text(encoding="utf-8")
    problems = []

    md = markdown.Markdown(
        extensions=["tables", "fenced_code", "sane_lists", "toc"],
        extension_configs={"toc": {"slugify": slugify_unicode}},
    )
    body = md.convert(text)
    # inline code breaks after - _ . / \ first, so a file name in a narrow cell keeps its words
    # whole ("x86_64." / "AppImage", not "x86_64.AppImag" / "e": overflow-wrap: anywhere broke
    # it inside the word, and Part View v0.9's English manual failed the readability check)
    body = re.sub(r"(?<!<pre>)<code>(.*?)</code>",
                  lambda m: "<code>" + re.sub(r"([-_./\\])(?=\w)", r"\1<wbr>", m.group(1)) + "</code>",
                  body, flags=re.S)

    # The title is the cover's; what stands before the first chapter is the introduction.
    title = re.search(r"<h1[^>]*>(.*?)</h1>", body, re.S)
    title_text = re.sub(r"<[^>]+>", "", title.group(1)) if title else name
    body = re.sub(r"<h1[^>]*>.*?</h1>\s*", "", body, count=1, flags=re.S)
    first = body.find("<h2")
    intro, chapters = (body[:first], body[first:]) if first >= 0 else (body, "")
    # The list of links at the top of the file is what the table of contents replaces.
    intro = re.sub(r"<ul>\s*(?:<li><a href=\"#[^\"]*\">[^<]*</a></li>\s*)+</ul>\s*", "", intro, count=1)

    # Numbers of chapters and sections; the table of contents.
    ids = set(re.findall(r'<h[1-6] id="([^"]+)"', body))
    numbers = [0, 0, 0]
    toc = []

    def number(m):
        level = int(m.group(1)) - 2
        numbers[level] += 1
        for deeper in range(level + 1, 3):
            numbers[deeper] = 0
        n = ".".join(str(x) for x in numbers[: level + 1])
        text = m.group(3)
        # a heading numbered in the source ("14.1. Recipes") keeps its number, not twice
        own = re.match(r"\s*(\d+(?:\.\d+)*)\.?\s+", text)
        if own:
            n = own.group(1)
            text = text[own.end():]
        if level < 2:
            toc.append((level, n, m.group(2), re.sub(r"<[^>]+>", "", text)))
        return f'<h{m.group(1)} id="{m.group(2)}"><span class="n">{n}</span> {text}</h{m.group(1)}>'

    chapters = re.sub(r'<h([234]) id="([^"]+)">(.*?)</h\1>', number, chapters, flags=re.S)

    # Pictures: each a numbered figure with what it shows as its caption.
    figures = []
    base = source.parent
    window = float(config.get("window_px", 1280))

    def figure(m):
        attrs = m.group(1)
        src = re.search(r'src="([^"]*)"', attrs).group(1)
        alt = re.search(r'alt="([^"]*)"', attrs)
        alt = alt.group(1) if alt else ""
        file = base / src
        size = image_size(file) if file.is_file() else None
        if not file.is_file():
            problems.append(f"picture not found: {src}")
        if not alt.strip():
            problems.append(f"picture without a description: {src}")
        n = len(figures) + 1
        figures.append((n, alt))
        tall = " class=\"tall\"" if size and size[1] > size[0] else ""
        # A full window takes the width of the text; a smaller picture is not blown up.
        width = f' style="width: {min(170.0, size[0] * 170.0 / window):.1f}mm"' if size else ""
        return (f'<figure id="fig-{n}"{tall}><img src="{html.escape(file.resolve().as_uri())}" alt="{alt}"{width}>'
                f'<figcaption><b>{t["figure"]} {n}.</b> {alt}</figcaption></figure>')

    # the introduction first: its pictures come before the chapters' (Fig. 1 on the first page)
    intro = re.sub(r"<p>\s*<img ([^>]*?)\s*/?>\s*</p>", figure, intro)
    chapters = re.sub(r"<p>\s*<img ([^>]*?)\s*/?>\s*</p>", figure, chapters)
    if re.search(r"<img (?![^>]*file:)", chapters):
        problems.append("a picture inside a line of text (it gets no number and no caption)")

    # Links inside the manual get the page they lead to; those that lead nowhere are told.
    def link(m):
        target = m.group(1)
        if target not in ids:
            problems.append(f"link to a heading that is not there: #{target}")
            return m.group(0)
        return f'<a class="internal" href="#{target}"'

    chapters = re.sub(r'<a href="#([^"]+)"', link, chapters)
    intro = re.sub(r'<a href="#([^"]+)"', link, intro)
    # A link to a file (the manual in the other language) goes where the config says.
    links = config.get("links", {})

    def file_link(m):
        target = m.group(1)
        if target in links:
            return f'<a href="{html.escape(links[target])}"'
        problems.append(f"link to a file, which a PDF cannot follow (\"links\" of the config): {target}")
        return m.group(0)

    chapters = re.sub(r'<a href="((?!https?:|mailto:|#)[^"]+)"', file_link, chapters)
    intro = re.sub(r'<a href="((?!https?:|mailto:|#)[^"]+)"', file_link, intro)

    items = []
    open_sub = False
    for level, n, anchor, label in toc:
        if level == 0:
            if open_sub:
                items.append("</ul>")
                open_sub = False
            if items:
                items.append("</li>")
            items.append(f'<li><a href="#{anchor}"><span class="n">{n}</span>{label}</a>')
        else:
            if not open_sub:
                items.append("<ul>")
                open_sub = True
            items.append(f'<li><a href="#{anchor}"><span class="n">{n}</span>{label}</a></li>')
    if open_sub:
        items.append("</ul>")
    if items:
        items.append("</li>")

    date = date_of(root, t["source"])
    logo = root / config["logo"] if config.get("logo") else None
    if logo and not logo.is_file():
        problems.append(f"logo not found: {config['logo']}")
    logo_tag = f'<img src="{logo.resolve().as_uri()}" alt="{html.escape(name)}">' if logo and logo.is_file() else ""
    css = CSS % {"footer": f"{t['version'].lower()} {version}", "page": t["page"], "name": name.replace('"', ""),
                 "logo_width": config.get("logo_width", "96mm")}
    keywords = ", ".join(k for k in (name, config.get("keywords", "")) if k)
    figure_list = "".join(
        f'<li><a href="#fig-{n}"><span class="n">{t["figure"]} {n}</span>{alt}</a></li>' for n, alt in figures)
    # the list of figures only when there are figures (a manual without any had an empty page
    # "Spis rysunków", in the bookmarks too: A-12 of Mosaic View's manual tests 2026-12-19)
    back = (f'<section class="back">\n<h2 id="figures">{t["figures"]}</h2>\n<ul class="figures">{figure_list}</ul>\n</section>'
            if figures else "")
    document = f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<title>{html.escape(title_text)}</title>
<meta name="author" content="{html.escape(config['author'])}">
<meta name="description" content="{html.escape(t['subject'])}">
<meta name="keywords" content="{html.escape(keywords)}">
<meta name="generator" content="View-Shell tools/manual_pdf.py">
{f'<meta name="dcterms.created" content="{date}">' if date else ''}
<style>{css}</style>
</head>
<body>
<section class="cover">
{logo_tag}
<p class="name">{html.escape(name)}</p>
<div class="rule"></div>
<h1>{html.escape(t['subtitle'])}</h1>
<p class="lead">{html.escape(t['lead'])}</p>
<p class="meta">{t['version']} {version}{f'<br>{date}' if date else ''}</p>
</section>
<section class="front">
<h2 style="border:0;margin-top:0;string-set:none">{t['contents']}</h2>
<ul class="toc">{''.join(items)}</ul>
</section>
<section class="intro">
{intro}
</section>
{chapters}
{back}
</body>
</html>
"""
    return document, problems, {"chapters": numbers[0], "figures": len(figures), "version": version, "file": t["file"]}


def split_character_maps():
    """Makes the text of the PDF searchable and copyable in every reader.

    A font's map from glyphs to characters may hold at most 100 entries in one block (PDF
    32000-1, 9.10.3); WeasyPrint up to 61 writes them all in one, and a strict reader (Ghostscript)
    then drops the whole map. Here the blocks are cut as the specification wants them, when
    the object is added to the file. A WeasyPrint that does it itself is left alone.
    """
    import pydyf

    add = pydyf.PDF.add_object
    if getattr(add, "manual_pdf_split", False):
        return

    def add_object(self, obj):
        lines = getattr(obj, "stream", None)
        if isinstance(lines, list):
            for i, line in enumerate(lines):
                if isinstance(line, bytes) and line.endswith(b" beginbfchar") and int(line.split()[0]) > 100:
                    end = lines.index(b"endbfchar", i)
                    entries = lines[i + 1:end]
                    blocks = []
                    for start in range(0, len(entries), 100):
                        part = entries[start:start + 100]
                        blocks += [f"{len(part)} beginbfchar".encode(), *part, b"endbfchar"]
                    obj.stream = lines[:i] + blocks + lines[end + 1:]
                    break
        return add(self, obj)

    add_object.manual_pdf_split = True
    pydyf.PDF.add_object = add_object


def readable_share(pdf: Path, words) -> float | None:
    """Which share of `words` Ghostscript reads out of the PDF; None without Ghostscript."""
    try:
        out = subprocess.run(["gs", "-q", "-dNOPAUSE", "-dBATCH", "-sDEVICE=txtwrite", "-sOutputFile=-", str(pdf)],
                             capture_output=True, text=True, check=False).stdout
    except OSError:
        return None
    # a word hyphenated at the end of a line ("re‐" / "moves") is read whole
    out = re.sub(r"[\u2010\u00ad-]\s*\n\s*", "", out)
    return sum(1 for w in words if w in out) / max(1, len(words))


def make(root: Path, lang: str, config: dict, version: str, output: str | None, html_out: str | None,
         check: bool) -> int:
    """One language's manual: its problems, else its PDF (or only the count with check)."""
    source = config[lang]["source"]
    document, problems, info = build(root, lang, config, version)
    for p in problems:
        print(f"{source}: {p}", file=sys.stderr)
    if problems:
        return 1
    if html_out:
        Path(html_out).write_text(document, encoding="utf-8")
    if check:
        print(f"{source}: {info['chapters']} chapters, {info['figures']} figures")
        return 0

    try:
        from weasyprint import HTML
    except ImportError:
        print("WeasyPrint is not installed (python3 -m pip install weasyprint, or the weasyprint package)", file=sys.stderr)
        return 2
    out = Path(output) if output else root / "artefacts" / f"{info['file']}-{info['version']}.pdf"
    out.parent.mkdir(parents=True, exist_ok=True)
    split_character_maps()
    rendered = HTML(string=document, base_url=str(root / "docs")).render()
    # Every numbered chapter must also be reachable from the PDF outline.
    bookmarks = {entry[0] for entry in rendered.make_bookmark_tree()}
    for number in range(1, info["chapters"] + 1):
        if not any(label.startswith(f"{number} ") for label in bookmarks):
            print(f"{out}: missing bookmark for chapter {number}", file=sys.stderr)
            return 1
    rendered.write_pdf(str(out))
    # The text must come back out of the file: a manual one cannot search is worth little.
    # the words of the text, not of its style sheet ("position: absolute" is never printed)
    text = re.sub(r"<[^>]+>", " ", re.sub(r"<style\b.*?</style>", " ", document, flags=re.S))
    words = sorted(set(re.findall(r"[^\W\d_]{7,}", text)))[::25]
    share = readable_share(out, words)
    if share is not None and share < 0.9:
        print(f"{out}: only {share:.0%} of the sampled words can be read out of the PDF", file=sys.stderr)
        return 1
    print(f"{out}: {len(rendered.pages)} pages, {info['chapters']} chapters, {info['figures']} figures, "
          f"{out.stat().st_size / 1e6:.1f} MB")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("root")
    ap.add_argument("--lang", choices=sorted(WORDS), default="pl")
    ap.add_argument("--all", action="store_true",
                    help="every language of the config, each into OUTDIR/<file>.pdf (no version in the name)")
    ap.add_argument("--outdir", help="with --all: the folder of the PDFs (default: ROOT/artefacts)")
    ap.add_argument("--config", help="the program's texts (default: ROOT/docs/manual-pdf.json)")
    ap.add_argument("--version", default="", help="the version on the cover, e.g. 1.6 (default: dev)")
    ap.add_argument("--output", help="the PDF (default: ROOT/artefacts/<file>-<version>.pdf)")
    ap.add_argument("--html", help="also write the HTML the PDF is made from")
    ap.add_argument("--check", action="store_true", help="only tell the problems; make no file")
    args = ap.parse_args()
    root = Path(args.root).resolve()
    config = load_config(root, args.config)
    version = args.version.strip().removeprefix("v") or "dev"
    if args.all:
        if args.output or args.html:
            print("--all writes into --outdir; --output and --html are for one --lang", file=sys.stderr)
            return 2
        langs = [lang for lang in sorted(WORDS) if lang in config]
        if not langs:
            print("the config has texts for no language", file=sys.stderr)
            return 2
        outdir = Path(args.outdir) if args.outdir else root / "artefacts"
        worst = 0
        for lang in langs:
            worst = max(worst, make(root, lang, config, version, str(outdir / f"{config[lang]['file']}.pdf"),
                                    None, args.check))
        return worst
    if args.lang not in config:
        print(f"the config has no texts for --lang {args.lang}", file=sys.stderr)
        return 2
    return make(root, args.lang, config, version, args.output, args.html, args.check)


if __name__ == "__main__":
    sys.exit(main())
