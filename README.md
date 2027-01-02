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
| `about/`, `shell/About.tsx`, `tools/about.mjs` | Help › About: the program, its description and license, the latest version on GitHub, what changed (the program's `docs/about.json`, the changes written at build time) | `about/README.md` |
| `term/` | the parts of a terminal: `server/proc.ts`, a shell in a pty of this computer (`shellProc`, `Proc`; needs `node-pty` among the program's modules); `server/ssh.ts`, the hosts of `~/.ssh/config`: connections with their questions (`SshNeed`: a key's trust, a password, a passphrase; `HostKeyChanged`), jump hosts, commands, shells, SFTP, tunnels (-L, -R, -D: `server/socks.ts`), X11, a `Keeper` for the passwords remembered (needs `ssh2`); `server/knownhosts.ts`; `shared/sshconfig.ts`, the config read and written; `shared/serial.ts`, the serial ports of a machine, the script that opens one (stty, cat), their lines and hex | SELforge, TERM View |
| `shell/Confirm.tsx`, `shell/unsaved.ts` | a question in the family's window (`Confirm`, `useConfirm`: Save / Don't save / Cancel, Replace / Cancel, Escape and a click beside it Cancel, 44 px for a finger, the texts in Polish and English) and the flow of unsaved changes without React (`guardUnsaved`: ask, save or drop, then the action; `writeAsking`: a 409 asked as an overwrite; `guardUnload`: closing the page with changes) | `shell/README.md` |
| `server/` | the server's shared guards: `siteGuard.ts` (the API only to the program's own page: Host, Origin, Sec-Fetch-Site) and `awake.ts` (the end of the server once no page is open, counted while the computer is awake); `program.ts` opens another View program in its own window; `range.ts`, a part of a file served (a film, a sound) | the files' heads |
| `server/prefs.ts`, `shell/prefs.ts` | the page's choices (theme, language, panels) kept by the server in `prefs.json` of the program's folder, so they survive a start on another port: `registerPrefs(app, { file })` (`GET`/`PUT /api/prefs`, behind the program's guard), `loadPrefs({ prefixes })` awaited in `main.tsx` before the page is drawn (localStorage filled from the server, every write under the prefixes sent back; the browser's old choices moved at the first run) | `shell/README.md` |
| `shell/ServerGone.tsx` | the server gone, said on the page: `connectAlive(url)` in place of `new EventSource("/api/alive")`, `<ServerGone lang>` a red banner at the bottom, "The application is not running." (Polish, English) after 2 s without the stream, gone by itself when the server is back on the same address, Reload when the stream tells of another run (`event: boot`) | `shell/README.md` |
| `docs/manifest-interfejsu.md` | the interface manifest of the family (Polish) | |
| `tools/manual_pdf.py` | the program's manual (`docs/podrecznik.md`, `docs/manual.md`) as a PDF to read and print | below |
| `LICENSE.txt` | the freeware license of every View program (English, then Polish); each program's `LICENSE` is a copy of it (CAD View: the GPL, its own) | below |
| `tools/third_party.mjs` | THIRD-PARTY-NOTICES of a package: Node.js, the production node_modules, what the page bundles, with their licenses' texts | below |
| `tools/mk_release.sh` | a release: the packages through the gate, the manual's PDFs, the notes with the SHA-256 table and the short list of changes, published on GitHub | below |
| `server/clipboard.ts` | Paste of a menu in the window of the macOS application, where a page may not read the clipboard: `pastesHere()` says the page is to ask the server, `readClipboard()` gives the text (`pbpaste`) | – |
| `tools/macapp/`, `server/launcher.ts` | the macOS application of a release, `<id>-<version>-macos-<arch>.zip` with `<Name>.app` (its own window, WKWebView): `mk_macapp.sh` builds it on Linux (zig, rcodesign), `watchLauncher(stop)` ends the server with its window | below |
| `docs/testy-manualne-wspolne.md` | the family's manual test plan (Polish): install, start and end, the address guard, update, About, the window, theme and language, help, touch, a lost server; cases `TM-WSP-…` the programs' own plans refer to | below |
| `tools/chromium.mjs` | the Chromium of a program's browser tests (`e2e/harness.ts`): `VIEW_CHROMIUM`, the program's own variable, else Playwright's own, else the newest installed | below |
| `tools/tm/` | manual tests driven by an agent on Linux: the program on Xvfb, Chromium by Playwright (`stg.py`), the tester's brief (`BRIEF.md`) | `tools/tm/README.md` |

```sh
git submodule add git@github.com:ArkadiuszRaj/View-Shell.git src/view-shell
git submodule update --init          # after a clone of the program
git -C src/view-shell pull && git add src/view-shell   # a newer View-Shell
```

The tests (`shell/*.test.ts`, `upgrade/server/*.test.ts`, `about/server/*.test.ts`, `server/*.test.ts`, `tools/*.test.ts`) run with the tests of every program
that has the submodule (its vitest takes `src/**/*.test.ts`).

## Licenses

Every View program has one license: freeware (`LICENSE.txt` here, English then Polish; the
sources are private, the packages public). A program's `LICENSE` is a copy of it (GitHub and
the packagers look for it at the root), its package.json says `"license": "SEE LICENSE IN
LICENSE"` and `"private": true`, its debian/copyright a `License: freeware` block with the text.
Help › About says it in two sentences, the same in every program. (View-Shell's own code is
MIT: `LICENSE`.)

A program that carries GPL code stays under the GPL (CAD View: LibreDWG and dxf-json, both
GPL-3.0): its docs/about.json says `"license": "GPL-3.0-only"`, its `LICENSE` is the GPL's text,
its package.json `"license": "GPL-3.0-only"`. Help › About then says the GPL's two sentences
and opens that LICENSE, tools/about.mjs copies it into dist/ instead of the freeware text, and
tools/mk_release.sh writes it, with a README that says so, into `<repository>-release`
(`about/README.md`).

The components of other authors a package carries are listed, with their licenses' texts, in
its THIRD-PARTY-NOTICES, beside LICENSE (point 5 of the license; MIT, BSD and Apache want their
notices shipped). The program's packaging/package.sh writes it when it stages a package:

```sh
node src/view-shell/tools/third_party.mjs . --name "FITS View" --version "$version" \
     --node "$node_version" --node-license "$lib/node/LICENSE" --out "$stage/THIRD-PARTY-NOTICES.txt"
```

Node.js (the runtime of the package), the production node_modules (package-lock.json), what
the page's bundle took from node_modules (React: the imports of src/client, src/shared and
shell/, with what they need), and `packaging/third-party.txt` when the program carries
something not from npm. No e-mail address (the names stay).

## A release

```sh
tools/mk_release.sh v1.7          # the program's own: exec src/view-shell/tools/mk_release.sh "$@"
tools/mk_release.sh --dry-run v1.7
```

One script for the family (it was a copy in every repository): the tag, `make packages` (the
gate `make test` in it) into the folder of the release, the manual's PDFs where the Makefile has
`manual`, the notes (the table `| \`file\` | size | \`sha-256\` |` that upgrade/ checks a
package against, how to install, the manual, "Zmiany / Changes": `tools/about.mjs --md`),
published in `<repository>-release` when it exists, its README and images written there.
The whole release holds the machine's build token (`build-token`, when it is there: one heavy
build at a time, the SSD's temperature watched), named after the repository; the program's
`packaging/package.sh` keeps its stages in the token's tmpfs directory (`BUILD_TMP`,
`/dev/shm/build/<name>`), and so is the folder of the release (`$BUILD_TMP/release-TAG`; with
`--no-publish` `artefacts/release-TAG/`): the packages go from RAM to GitHub, not through the SSD.
`--help` says the rest. A program's `tools/mk_release.sh` is three lines:

```sh
#!/usr/bin/env bash
# the release: View-Shell's tools/mk_release.sh (the submodule src/view-shell)
cd "$(dirname "$0")/.." && exec src/view-shell/tools/mk_release.sh "$@"
```

## The macOS application

`tools/macapp/` makes of a program's macOS stage (`lib/<id>` with Node.js for macOS, the
same as in the `.tar.gz` with `install.sh`) the application `<Name>.app`, in the release as
`<id>-<version>-macos-<arch>.zip`: unpacked by the Finder, dragged into Applications, opened
from the Dock, the first time through System Settings › Privacy & Security › Open Anyway (not
notarized by Apple). Its program is `launcher.c`, plain C over the Objective-C runtime (AppKit
and WebKit opened with dlopen, no SDK of Apple): it starts `lib/<id>/bin/<id>.js --no-open`,
shows the address the server prints (`listening on http://…`) in a window of its own
(WKWebView), links elsewhere in the default browser, the page's file window, alert, confirm
and prompt as the panels of macOS, downloads into ~/Downloads, the server's log in
`~/.cache/<id>/<id>.log` and on its own output (Start View, starting `<Name>.app/Contents/MacOS/<id>`,
reads the address there); `--version` and `--help` are answered by the server, no window. All of it built on Linux, in the program's `packaging/package.sh`:

```sh
mk=$root/src/view-shell/tools/macapp/mk_macapp.sh
"$mk" app --id cad-viewer --name "CAD View" --version "$version" --num "$win_num" --arch "$mac_arch" \
    --lib "$mac_stage/lib" --icon "$root/packaging/cad-viewer.svg" --out "$work/mac/app/CAD View.app" \
    --file "$mac_stage/LICENSE.txt" --file "$mac_stage/THIRD-PARTY-NOTICES.txt" --file "$mac_stage/COPYRIGHT.txt"
"$mk" zip "$work/mac/app/CAD View.app" "$dist/$mac_name.zip"     # make mac
```

zig (0.17.1 of ziglang.org, checked against its index; `ZIG`: your own) and rcodesign (0.29.0,
its SHA-256 pinned) are downloaded once into `~/.cache/view-shell-macapp` (`MACAPP_CACHE`); the
icon is drawn from the program's SVG with ImageMagick. `--plist-extra` adds keys of the
program's own to Info.plist (Mosaic View: the Photos library). The server ends with the window:

```ts
import { watchLauncher } from "../view-shell/server/launcher.js";
watchLauncher(stop);   // after the server listens; nothing besides the macOS app
```

`upgrade/` knows such an install (`macapp`): the newer `.zip` of the release unpacked next to
the bundle and put in its place, the app started again. `tools/mk_release.sh` describes the
`.zip` in the notes. `mk_macapp.sh --help` says the rest.

## The browser of the browser tests

```ts
import { chromiumPath } from "../src/view-shell/tools/chromium.mjs";
chromium.launch({ executablePath: chromiumPath(["FITS_VIEW_CHROMIUM"]) });   // e2e/harness.ts
```

`chromiumPath(appVars?: string[]): string | undefined`, one way for every program's
`npx tsx --test e2e/*.test.ts` to find Chromium. In this order: `VIEW_CHROMIUM` (the family's
variable, for every program), the program's own variables given (`FITS_VIEW_CHROMIUM`, …, as
its harness honoured them), `START_VIEW_CHROMIUM` and `CHROME`; else `undefined` when the
browsers the program's playwright-core expects (its Chromium and headless shell revision) are
installed, so Playwright decides; else the newest installed `chromium_headless_shell-N`, then
`chromium-N`, of `PLAYWRIGHT_BROWSERS_PATH` or the platform's cache (`~/.cache/ms-playwright`
on Linux, `$XDG_CACHE_HOME` when set; `~/Library/Caches/ms-playwright` on macOS;
`%LOCALAPPDATA%\ms-playwright` on Windows), with the executable inside it each platform has.
So the tests run when playwright-core was updated and wants a revision not downloaded yet
(`npx playwright-core install chromium-headless-shell` fetches it). Nothing installed and no
variable: `undefined`, and Playwright says what is missing.

## Manual tests

The family's manual test plan is `docs/testy-manualne-wspolne.md` (Polish): what every program
shares, as cases `TM-WSP-INS-…` to `TM-WSP-ERR-01`, each marked **Wykonanie:** agent (Linux,
`tools/tm`) or człowiek (Windows, macOS, a real touch screen, a package installed, hardware). A
program's `docs/testy-manualne.md` refers to them and holds only its own cases.

`tools/tm/` lets an agent go through them: `stg.py` starts the program's package with
`--no-open --port N` (or what its `docs/about.json` block `"tm"` says), reads its address from
`listening on …`, opens Chromium on the Xvfb screen `:99` and gives the Playwright page,
screenshots and the page's errors; `BRIEF.md` is the tester's brief (input, output in
`wyniki.md` / `bledy.md`, the rules). One program and one Chromium at a time on a machine; kill
only by PID. Details: `tools/tm/README.md`.

## The manual as a PDF

```sh
python3 src/view-shell/tools/manual_pdf.py . --lang pl --version 1.6 --output artefacts/App-podrecznik.pdf
python3 src/view-shell/tools/manual_pdf.py . --lang en --check     # only the problems, no file
python3 src/view-shell/tools/manual_pdf.py . --all --outdir artefacts   # every language, <file>.pdf
```

A release needs nothing more than `docs/manual-pdf.json`: `tools/mk_release.sh` then makes
the PDFs of every language of it (`--all`, the tag's version on the cover) and publishes them
with the packages, as `releases/latest/download/<file>.pdf`. A program's own Makefile target
`manual` is not needed (where one is, the script uses it instead).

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
