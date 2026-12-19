# upgrade/ — a program updating itself

> **PL.** Kod aktualizacji programów rodziny: katalog `upgrade/` repozytorium **View-Shell**,
> submodułu każdego programu (`src/view-shell/`); **nie zmienia się go w programie**.
>
> **EN.** The family's self-update: the `upgrade/` folder of the **View-Shell** repository, a
> submodule of every program (`src/view-shell/`); **it is not changed in the program**.

What it does: at the start (and on demand) the program looks for its latest release —
`<repository>-release` (public, no token needed) read from GitHub's **web pages**, the way a person
reads them in the browser (`server/web.ts`): the redirect of `releases/latest` gives the tag,
`releases.atom` the notes of that tag (the SHA-256 table and the list of changes, turned back into
the text `tools/mk_release.sh` wrote), the files are the rows of that table, fetched from
`releases/download/<tag>/<file>`. Not api.github.com: its 60 questions an hour per address without
a token are shared by every program and every computer behind the same router, and once spent no
update was seen; the pages have no such limit. The web's answers are kept in
`<cache>/upgrade-release.json` (`web`) and believed for 4 minutes (`FRESH_MS`). A running program
looks at the start and then every 5 minutes (`CHECK_MS`), and its page asks its server as often,
so a program left open sees a new release too; "Look for a new version" and Help › About's
**Check for updates** ask at once; the feed's ETag is sent back. Only when there is no `<repository>-release`
(a 404) the repository itself is asked, by the API and only with a token (GITHUB_TOKEN, GH_TOKEN,
`gh auth token`): its answers kept there with their ETag, the token's limit (5000 an hour) kept as
`pausedToken`. A newer one is offered in a box at the bottom right (Upgrade, Later,
Skip this version). Upgrade is always a click: the package for the way the program was installed
(AppImage, .deb, Windows setup.exe, macOS tar.gz, the macOS .app of the .zip) is fetched, checked against the SHA-256 in the
release notes, installed, and the new version started on the same files.

## The files

`server/upgrade.ts` (with its test) and `client/upgrade.ts`, used where they are:
`src/view-shell/upgrade/server/upgrade.js` and `src/view-shell/upgrade/client/upgrade`.

## Wiring it in (once per program)

Server (after the other routes; `stop(then?)` closes the server and ends the process, `then`
run in between):

```ts
import { packageRoot, registerUpgrade } from "../view-shell/upgrade/server/upgrade.js";
registerUpgrade(app, { id: "cad-viewer", repo: "CAD-View", version: version(), root: packageRoot(here), cache: cacheHome(), stop });
```

Client (`main.tsx`, once; `headers`: what every request of the page carries; `unsaved`: true
while the page has unsaved work, so Windows does not close it for the installer):

```ts
import { mountUpgrade } from "../view-shell/upgrade/client/upgrade";
mountUpgrade("CAD View", { headers, unsaved: () => hasUnsaved() });
```

`registerUpgrade` returns `{ latest }`: the latest release (the one of the offer; `latest(true)`:
GitHub at once, About's Check for updates), for Help › About (`about/server/about.ts`: `registerAbout(app, { …, latest: upgrade.latest })`).
The box also answers About's update action, the event `view-shell:upgrade` (`UPGRADE_EVENT`):
it shows the release, even a skipped one, and installs an installable one at once.

The release of the program goes to `<repository>-release` (tools/mk_release.sh does it when that
repository exists), with the SHA-256 table in the notes.
