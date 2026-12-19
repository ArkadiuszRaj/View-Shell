# about/ — Help › About

> **PL.** Okno **Pomoc › O programie** każdego programu rodziny: katalog `about/` (serwer),
> `shell/About.tsx` (okno) i `tools/about.mjs` (lista zmian przy budowaniu) repozytorium
> **View-Shell**, submodułu każdego programu (`src/view-shell/`); **nie zmienia się ich w
> programie**. Program daje tylko swój `docs/about.json`.
>
> **EN.** Every program's **Help › About**: the server (`about/server/about.ts`), the window
> (`shell/About.tsx`) and the list of changes written at build time (`tools/about.mjs`), in
> View-Shell; a program gives only its `docs/about.json`.

The window shows, in Polish or English (the page's language):

- the program: its logo (the program's own, a prop), name and version;
- what it is, in one or two sentences;
- its license in two sentences, the same for every program (the family's freeware license,
  `LICENSE.txt` of View-Shell; a program of its own license, docs/about.json `license`, has
  that license's), with its full text (opened in the window);
- the latest version on GitHub (`<repository>-release`, asked the way `upgrade/` asks: the same
  `latestRelease`, from GitHub's web pages, not its API, the same cache
  `<cache>/upgrade-release.json`), and when it is newer
  the program's update action and what changed in it (the "Zmiany / Changes" list of its
  release notes, written by `tools/mk_release.sh`); the button **Check for updates** / **Sprawdź
  aktualizacje** asks GitHub at once (`GET /api/about?check=1`, the program's `latest(true)`),
  besides the program's own check every 5 minutes;
- what changed in this version: a short list from the subjects of the commits since the
  previous tag; on the Polish page in the program's Polish words when its
  `docs/changes-pl.json` names them (below).

It closes as the manifest's windows do (chapter 16): ✕, Escape, a click beside it.

## docs/about.json (the program's, one file)

```json
{
  "name": "FITS View",
  "repo": "FITS-View",
  "pl": { "description": "Przeglądarka plików FITS: …" },
  "en": { "description": "A viewer of FITS files: …" }
}
```

`description`: one or two sentences. No e-mail address anywhere in it.

The license is the family's freeware for every program (its two sentences are the window's,
its text View-Shell's `LICENSE.txt`), unless docs/about.json names one of its own:

```json
{ "name": "CAD View", "repo": "CAD-View", "license": "GPL-3.0-only", "pl": { … }, "en": { … } }
```

`license` (SPDX; optional, `"freeware"` is the same as none) is for a program that carries
GPL code and so stays under the GPL (CAD View: LibreDWG, dxf-json). Then:

- the window says the GPL's two sentences (`GPL-3.0-only`, `GPL-3.0-or-later`, `GPL-3.0+`):
  *Free software under the GNU GPL version 3: you may use, change and pass it on under its
  terms. No warranty; the full license text is in the LICENSE file.* / *Wolne oprogramowanie na
  licencji GNU GPL w wersji 3: …*; another id by its name;
- the license's text is the program's own `LICENSE` (GET /api/about/license serves it before
  any copy; `tools/about.mjs` copies it, not View-Shell's LICENSE.txt, into dist/LICENSE.txt);
- `tools/mk_release.sh` writes the program's `LICENSE`, not the freeware one, into
  `<repository>-release`, and the README there says that license;
- THIRD-PARTY-NOTICES is written as for every program.

The program's `LICENSE`, package.json `"license"` and debian/copyright then say that license, not
freeware.

## The changes, at build time

A package has no git, so the program's `npm run build` ends with

```sh
node src/view-shell/tools/about.mjs          # docs/about.json + the changes -> dist/about.json, View-Shell LICENSE.txt (or the program's own LICENSE) -> dist/LICENSE.txt
node src/view-shell/tools/about.mjs . --md   # the changes as a Markdown list (tools/mk_release.sh)
```

The range: at a tag v1.7 (a release: mk_release.sh tags before it builds) v1.6..v1.7; elsewhere
the last tag..HEAD. Each subject is cut to its first clause (up to the first `;`, then at a `:`,
` — `, ` (` or `, ` within about 100 characters); merges and trivial commits (a bump, a typo,
screenshots, CI only) are left out, the commits that only move the submodule (a subject
"View-Shell moved to …" or "src/view-shell moved …", or src/view-shell the only file touched),
and any e-mail address. The version of the build (as
`git describe` names the packages: `1.7`, `1.7+3.gabc1234`) is written with them: a checkout's
package.json says 0.1.0.

## Wiring it in (once per program)

Server, after `registerUpgrade` (which returns `latest`):

```ts
import { registerAbout } from "../view-shell/about/server/about.js";
const upgrade = registerUpgrade(app, { id, repo, version: version(), root: packageRoot(here), cache: cacheHome(), stop });
registerAbout(app, { version: version(), root: packageRoot(here), latest: upgrade.latest });
```

One build serving two programs (Start View and SELstart): `name` gives the name shown.

Without `upgrade/` (SELect): `registerAbout(app, { version, root, cache })` looks on GitHub
with the same `latestRelease`; Start View gives its own `latest` (its releases.ts).

Client, the command `help.about` (menu Help › About …):

```tsx
import { About } from "../view-shell/shell/About";
{about && <About logo={<Mark size={48} />} lang={lang} onClose={closeAbout} />}
```

`headers` (what every request carries: SELforge's X-Token), `onUpdate` (the program's own
update action; default: the event `view-shell:upgrade`, upon which `upgrade/client`'s box
installs the release and offers the restart), `children` (what only this program shows:
diagnostics, the versions of its libraries).

`package.json`: `"build": "… && node src/view-shell/tools/about.mjs"`.

## Endpoints

- `GET /api/about` — `AboutState`: `name`, `version`, `repo`, `licenseFile`, `license` (only a
  license of its own), `pl`, `en`
  (`description`), `changes` (`since`, `to`, `items`), `latest` (`tag`,
  `version`, `url`, `newer`, `installable`, `changes`) when GitHub answered within 5 s;
  `?github=0` at once without it (the window shows the rest while it waits).
- `GET /api/about/license` — the license as text (dist/LICENSE.txt, else the checkout's LICENSE;
  with a license of its own the checkout's LICENSE first; 404 without one).

Tests: `about/server/about.test.ts`, `shell/About.test.ts`, `tools/about.test.ts` (run by every
program's vitest).

## docs/changes-pl.json (optional)

The subjects of the commits are English; the Polish page lists a change in the program's own
words when this file names it, by the start of the change as the list has it (the longest start
it begins with); `""` leaves a change out of every list, the release notes too (what only the
one who builds cares about). A change not named is listed as it is.

```json
{
  "A-9 (manual tests 2026-12-19)": "Jeden wielokropek przy „Dodaj dekorację”",
  "Packages built in RAM": ""
}
```

