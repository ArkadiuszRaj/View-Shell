# tools/tm — manual tests of a View program, driven by an agent

> **PL.** Narzędzia do przechodzenia planów testów ręcznych (`docs/testy-manualne.md` programu
> i wspólnego `docs/testy-manualne-wspolne.md` tutaj) przez agenta na Linuksie: program na
> wirtualnym ekranie Xvfb, Chromium sterowany przez Playwright, zrzuty oceniane okiem.
> Instrukcja dla agenta testującego: [BRIEF.md](BRIEF.md).
>
> **EN.** Tools to go through the manual test plans (a program's `docs/testy-manualne.md` and the
> family's [`docs/testy-manualne-wspolne.md`](../../docs/testy-manualne-wspolne.md)) by an agent on
> Linux: the program on an Xvfb screen, Chromium driven by Playwright, the screenshots judged by
> eye. The instructions for a tester agent: [BRIEF.md](BRIEF.md).

| file | what |
|------|------|
| `stg.py` | `Session`: starts the program, reads its address, opens Chromium on `:99`; `page`, `shot`, `menu`, `errors`, `http`, `kill` |
| `BRIEF.md` | the instructions for a tester agent (Polish): input, output, rules |

**The heat rule: one program and one Chromium at a time on this machine.** Never several agents
with sessions in parallel (the computer overheats). `Session` takes a lock shared by every user of
it (`~/.cache/view-tm.lock`, `STG_LOCK`): a second session waits until the first one ends. No
parallel scripts, no builds meanwhile.

**Kill only by PID.** Only the processes you started, by their PID (`Session` ends its own process
group, `os.killpg` of the program it started). Never `pkill -f`, `killall`, nor a pattern: other
sessions run the same programs.

## Setup (once)

```sh
sudo apt install xvfb xdotool x11-utils          # the screen, input by hand, xdpyinfo/xwininfo
python3 -m venv ~/.venvs/view-tm
~/.venvs/view-tm/bin/pip install playwright
~/.venvs/view-tm/bin/python -m playwright install chromium   # skip when ~/.cache/ms-playwright/chromium-<n> is there
```

The browser is the newest `~/.cache/ms-playwright/chromium-<n>/chrome-linux64/chrome` (the one
the programs' own e2e tests use), `STG_CHROME` to name another. It runs with a window
(`headless=False`) on the Xvfb screen: the page behaves as in a real browser (focus, pointer,
`matchMedia`).

## The screen

```sh
Xvfb :99 -screen 0 1920x1080x24 -nolisten tcp >/dev/null 2>&1 &
echo $! > "$RUN/xvfb.pid"                         # stop: kill "$(cat "$RUN/xvfb.pid")"
xdpyinfo -display :99 >/dev/null && echo up
```

One Xvfb for everyone: start it only when `xdpyinfo -display :99` fails, and stop only the one you
started. `stg.py` sets `DISPLAY=:99` for the program and for Chromium whatever the session's
`DISPLAY` is (over SSH that is the user's screen: never draw there). `STG_DISPLAY` names another.
A look at the whole screen, outside Playwright: `import -window root -display :99 shot.png`
(ImageMagick), `xdotool` for keys that must come from the X server.

## What the program is started with

`Session(app, port, out, repo=…, args=[…])` runs

```
<app> <args…> <start…> <extra…>        e.g. fits-viewer-1.7-x86_64.AppImage image.fits --no-open --port 5401
```

- `app`: the package (an AppImage, `/opt/<id>/bin/<id>` of an unpacked .deb) or a checkout's
  command as a list (`["node", "/path/FITS-View/bin/fits-viewer.js"]`); a test of a release uses
  the package, never a build of its own;
- `args`: the files or the folder of the case;
- `start` and `url`: from the constructor, else from the program's `docs/about.json` (`repo=`),
  block `"tm"`, else the family's:

```json
"tm": { "start": ["--no-open", "--port", "{port}"], "url": "(?:listening on|pc-view [^:]*:)\\s+(https?://\\S+)" }
```

`{port}` and `{lang}` are filled in. The family's `url` is Start View's `urlInLog`: every program
prints `listening on http://127.0.0.1:N/`, with `?k=<key>` (Start View, CAN View, CAM View, Flow
View) or `?t=<token>` (SELforge) when its API asks for one; PC View prints
`pc-view <version>: http://…`. Group 1 of the regex is the address. A program gives a `"tm"` block
only where it differs. The block is read from the checkout named by `repo=`, not from the package:
without `repo=`, or with a checkout older than the block, the family's `start` is used, and PC View
then stops at once on `--no-open` (exit 2; its block came with 7b287e3). Give `repo=` always, or
`start=[…]` yourself:

| program | `"tm"` |
|---------|--------|
| most (FITS View, CAD View, PDF View, …) | none: the family's |
| SELect (`--no-browser`, also `--no-open`) | none |
| PC View (a service: no `--no-open`, a fixed port 8080 by default) | `{ "start": ["--port", "{port}", "--demo"] }` |

`lang="pl"` gives the browser the locale pl-PL: a fresh page takes its language from it
(`navigator.language`) until Widok › Język is chosen. A program with a `--lang` flag puts
`"--lang", "{lang}"` in its `start`.

The program runs with `HOME` (and `XDG_CACHE_HOME`, `XDG_CONFIG_HOME`, `XDG_DATA_HOME`) in the
run's own folder (`home=`, `STG_HOME`, else `<run>/home`): its cache (`upgrade.json`,
`upgrade-release.json`, the app window's profile) never touches the user's. Its output goes to
`<run>/app-<port>.log`.

Every session is a fresh browser profile (an empty localStorage). `profile=<dir>` keeps one
from run to run: the theme and language of TM-WSP-THM-01.

## One case, scripted

A script per case in `$RUN/scripts/`, run with the venv's python:

```python
# scripts/wsp_abt_01.py — TM-WSP-ABT-01 on FITS View
import os, sys
sys.path.insert(0, "/media/ssd/git/other/View-Shell/tools/tm")
from stg import Session

RUN = os.environ["RUN"]
APP = "/media/ssd/git/other/FITS-View/artefacts/release-v1.7/fits-viewer-1.7-x86_64.AppImage"
with Session(APP, port=5401, out=RUN + "/shots", repo="/media/ssd/git/other/FITS-View", lang="pl") as s:
    s.menu("Pomoc", "O programie FITS View")
    s.page.wait_for_selector(".about-window")
    s.page.wait_for_timeout(5000)                 # the GitHub line: at most 5 s
    s.shot("wsp_abt_01_okno")
    s.page.get_by_role("button", name="Pełny tekst licencji (LICENSE)").click()
    s.shot("wsp_abt_01_licencja")
    print(s.page.locator(".about-window").inner_text())
    print("errors:", s.errors or "none")
```

```sh
RUN=$SCRATCH/runs/A ~/.venvs/view-tm/bin/python "$RUN/scripts/wsp_abt_01.py"
```

Then look at the screenshots (an agent: the Read tool on the PNG): that is the check of the
case's **Wynik**, not the script's exit code. Find elements by role and name
(`get_by_role("button", name=…)`, `get_by_text`), the family's classes (`shell/README.md`: `.rail`,
`.side-panel`, `.toolbar`, `.about-window`, `[data-command=…]`), keys with
`s.page.keyboard.press("F1")`, a canvas with `s.page.mouse` inside its `bounding_box()`.

A smoke test of a package: `python stg.py --port 5401 --out /tmp/x --repo R -- APP [FILE]`.

Touch is emulated: `Session(…, has_touch=True)`, `s.page.touchscreen.tap(x, y)`; a hold and a
pinch by CDP `Input.dispatchTouchEvent` (`s.ctx.new_cdp_session(s.page)`). Say in the note that
it was emulated, and check `matchMedia("(pointer: coarse)").matches`: when false, the 44 px of
`--hit` is not what the emulation shows (it is only on a real touch screen).

### Pitfalls

- A program started with `--no-open` keeps running until stopped; without it, it stops about 15 s
  after its last page closed (2 minutes when no page ever came). One session per scenario: a
  closed page is a stopped program.
- Each agent has its own range of ports (5400–5409, 5410–5419, …); `Session` refuses a port that
  is taken. Start View's port is fixed (8090, SELstart 8091): one Start View at a time.
- The upgrade check asks GitHub at the start: offline, the box does not come, the About line says
  it could not check.
- Waits: `wait_for_selector` on what the case shows, not `networkidle` (the page holds the event
  stream `/api/alive` open for good).

## Results

In the run's folder (`$RUN`, outside the repositories; `runs/` is in `.gitignore` here):

```
$RUN/wyniki.md      the plan's sections copied, each case's box filled in
$RUN/bledy.md       the errors and gaps found
$RUN/shots/         the screenshots          $RUN/scripts/   the scripts
```

Per case in `wyniki.md`, one line per box:

```
- [x] mysz — OK|BŁĄD|BRAK|NIE DOTYCZY|NIE WYKONANO: what was done, what happened (shot at a BŁĄD)
```

`bledy.md`, per finding: id `<GROUP>-n`, the TM case, the weight (krytyczny / poważny / drobny /
kosmetyczny), the steps (on the repositories' data, not scratch paths), expected vs actual, the
screenshot. Details: [BRIEF.md](BRIEF.md).

## A run of a program: the agents, the report

The session that runs the tests splits the program's plan (and the shared `TM-WSP-…` cases) into
groups and starts **one tester agent per group, one after another** (never two at once: the
lock of `Session` makes a second one wait anyway). Each gets [BRIEF.md](BRIEF.md) with its
program, package, sections, ports and `$RUN`. The session then merges the groups' `wyniki.md` and
`bledy.md` into one report, a table of the counts per group and the most important errors first,
and copies the run (report, `runs/<GROUP>/` with shots and scripts, without data and homes) to
`<REPO>/artefacts/testy-reczne-<date>-<label>/` (ignored by git), where the user reads it. The dates
are not written into the plan's tables.

## The SSD's temperature, the package in RAM

The repositories' SSD (sda) overheats. `Session` waits before it starts while the disk is
`STG_HOT` °C (75) or more, until `STG_COOL` (65) (the disk idles at 61-64 °C while other sessions work: a lower one may never come); `python3 stg.py --tempwait` does the same before
a heavy step outside a session (`STG_DISK`: another disk). `stg.local_copy(APP)` copies the package
once into `/dev/shm/view-tm/app/` so the sessions read it from RAM, not from the SSD.
