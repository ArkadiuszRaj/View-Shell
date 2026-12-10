# View-Shell

> **PL.** Wspólny kod rodziny programów View (Start View, CAD View, PDF View, … SELforge,
> SELect, HAPLA Home): okno (`shell/`), aktualizacja programu (`upgrade/`) i manifest
> interfejsu (`docs/manifest-interfejsu.md`). Każdy program ma to repozytorium jako submoduł
> gita w `src/view-shell/` i nie zmienia go u siebie; poprawki idą tutaj, a program przesuwa
> submoduł.
>
> **EN.** The shared code of the View family of programs: the window (`shell/`), the program
> updating itself (`upgrade/`) and the interface manifest (`docs/manifest-interfejsu.md`). Every
> program has this repository as a git submodule at `src/view-shell/` and does not change it;
> fixes go here, and the program moves its submodule.

| folder | what | details |
|--------|------|---------|
| `shell/` | the parts of the window: menu bar, toolbar and palette, rail and panels, status bar, tooltips, gestures, the manual (React) | `shell/README.md` |
| `upgrade/` | a newer release of the program offered, fetched, checked against its SHA-256 and installed the way the program was installed (fastify server + a box on the page) | `upgrade/README.md` |
| `docs/manifest-interfejsu.md` | the interface manifest of the family (Polish) | |
| `tools/manual_pdf.py` | the program's manual (`docs/podrecznik.md`, `docs/manual.md`) as a PDF to read and print | below |

```sh
git submodule add git@github.com:ArkadiuszRaj/View-Shell.git src/view-shell
git submodule update --init          # after a clone of the program
git -C src/view-shell pull && git add src/view-shell   # a newer View-Shell
```

The tests (`shell/*.test.ts`, `upgrade/server/*.test.ts`) run with the tests of every program
that has the submodule (its vitest takes `src/**/*.test.ts`).

## The manual as a PDF

```sh
python3 src/view-shell/tools/manual_pdf.py . --lang pl --version 1.6 --output artefacts/App-podrecznik.pdf
python3 src/view-shell/tools/manual_pdf.py . --lang en --check     # only the problems, no file
```

A cover with the logo, the name and the version, a table of contents with page numbers,
numbered chapters (a number the heading already has is kept) and figures (a picture alone in a
paragraph, its description as the caption), a running head with the chapter, page references
after the links inside the manual, PDF bookmarks and properties (title, author, subject,
keywords). `--check` fails on a link to a heading that is not there, a missing picture or one
without a description, a link to a file; it needs no WeasyPrint. Needs python3-markdown and
WeasyPrint (Debian: `python3-markdown weasyprint`); nothing of them goes into the program.

What is the program's is in its `docs/manual-pdf.json`: `name`, `author` (a name, never an
e-mail address), `keywords`, `logo` (from the root, PNG or SVG) and `logo_width`, `window_px`
(the width of a screenshot of the whole window: it takes the width of the text), `links` (where
a link to a file goes, e.g. the manual in the other language to its PDF in the latest
release), and per language `source`, `file`, `subtitle`, `lead`, `subject`. The words of the PDF
itself ("Spis treści", "Rys.", "s.") are the tool's. The version is given (`--version`, from
git in the program's Makefile, the tag in its release); `dev` without it. The tool reads
nothing else of the program. From SELtrace's `tools/manual_pdf.py`, which stays its own.

Taken over from View-Launcher (Start View) on 2026-12-10, where its history is (`shell/`,
`upgrade/`, `docs/manifest-interfejsu.md` up to commit 065e1cd).
