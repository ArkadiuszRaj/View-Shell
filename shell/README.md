# shell/ — the shared parts of the window

> **PL.** Wspólny kod okna rodziny programów: katalog `shell/` repozytorium **View-Shell**
> (razem z `upgrade/` i manifestem interfejsu, `docs/manifest-interfejsu.md`). Programy mają
> View-Shell jako submoduł gita w `src/view-shell/` — **nie zmienia się go w programie**.
> Poprawki i dodatki idą tutaj, a program przesuwa submoduł. Dodatki jednego programu, zanim
> trafią tutaj, leżą w jego `shell-extra/`.
>
> **EN.** The shared code of the family's window: the `shell/` folder of the **View-Shell**
> repository (with `upgrade/` and the interface manifest, `docs/manifest-interfejsu.md`).
> Programs have View-Shell as a git submodule at `src/view-shell/` — **it is not changed in the
> program**. Fixes and additions go here, and a program moves its submodule. A program's
> additions wait in its own `shell-extra/` until they come here.

**shell 2.6, 2026-12-12.**

The parts of the window every program of the family uses, by the interface manifest (chapter
14). Start View uses them itself and is their first test. A program attaches View-Shell as a submodule,
imports `shell.css` once, and defines its colours (`--bg`, `--panel`, `--line`,
`--text`, `--dim`, `--accent`, `--on-accent`; `--bar`, `--active`, `--danger` optional).

## Attaching it to a program

```sh
git submodule add git@github.com:ArkadiuszRaj/View-Shell.git src/view-shell
# later, a newer View-Shell:
git -C src/view-shell pull && git add src/view-shell && git commit
```

The client imports `../view-shell/shell/…` (from `src/client/`); the server
`../view-shell/upgrade/server/upgrade.js` (the server's `rootDir` is `src`). Then the program's
tests; nothing in the submodule is edited from the program. What the program needed beyond
shell/ stays in its `shell-extra/` and is proposed here. (SELscope, inside SafeEmbeddedLibrary,
still carries a copy.)

## The classes are shell's

`shell.css` styles general names: `.menu`, `.menubar`, `.menubar-row`, `.doc-name`, `.toolbar`,
`.tool`, `.tool-group`, `.seg`, `.more`, `.palette`, `.palette-group`, `.tip`, `.rail`, `.rail-tab`,
`.side-panel`, `.panel-head`, `.panel-body`, `.help`, `.status-item`, `.status-choice`,
`.menu-button`. The tests and the styles of every program stand on them, so they keep their
names. The rule: **a program does not define these classes** for its own elements (its
dialog's list is not `.menu`, its manual page is not `.help`); it may add to them only in its
zone (`.menubar-row .logo`, `.side-panel .my-thing`), never change what shell gives them.

## The parts

| file | what | manifest |
|------|------|----------|
| `commands.ts` | `Command` (one definition per command: `shortcut`, `also` for more keys, `tip` for its menu item), `buildMenus`, `comboOf` (Shift with a letter under Ctrl/Alt, a digit and ` under Ctrl by place, the menus' names: ← → ↑ ↓ Space Esc), `keyLabel` (a key as the menus show it, a chord press by press: "Ctrl+K Ctrl+←"), `bindShortcuts(commands, { aside, inFields })` (capture phase; not over an open menu, a window (not a closed `<dialog>`) or `data-own-keys`, but a command's F key eaten there; from a field of text only Ctrl/Alt combinations and F keys, not the field's editing keys; a control's own plain keys left to it (`controlKeeps`: a slider's arrows, Home, End, PageUp/Down; a select's letters and arrows; Space of a check box or a radio); a greyed command's key eaten; a chord not pressed), `shortcutOf`, `keysAside`, `WINDOW_OPEN`, `isTextField`, `controlKeeps`, `passesField`, `isFKey`, `isChord`, `checkRegistry` (rule 1, `also` counted, a chord whole) | 4, 12 |
| `MenuBar.tsx` | the menu bar: tap or click, mouse moves between open menus, arrows, Escape; submenus `position: fixed` beside their row; an item's `tip` and a greyed item's reason in the family's tooltip; folds into ☰ by measure (`nameRoom`, 160 px by default, kept for the document's name), its parts opening in place | 5 |
| `Tip.tsx` | `useTip`, `TipButton`, `TipLink`, `TipSpan` (the caller's own handlers kept: `withTip`): the tooltip of a resting mouse and of a held finger (lifting does not press; any new touch puts it away); `holdTitles()` / `installHoldTitles()`: the `title` of any other element shown to a held finger | 11 |
| `Rail.tsx` | `Rail` (tabs at the right edge, one panel; a tab's `mark` "2" / "!", `lower`, `group` with rules, `disabled` greyed by `aria-disabled` with its reason in the tooltip; `onOpen(id, { tab, shiftKey })`), `SidePanel` (head, handle, over the document below 900 px; a touch on the document puts it away, not one on the bars, menus, windows, `[data-keep-panel]`: `KEEP_PANEL`; `hidden` keeps it mounted) | 8 |
| `Help.tsx` | `HelpPanel` (one `md`, or `docs` by file name with `doc`/`onDoc`: links between them; what it scrolls: the nearest box around it that scrolls, `scrollerOf`, or `scroller`), `HelpDocs` (the switch for the panel's head), `renderMarkdown` (nested lists, code in a list, an HTML `<img>`, GitHub's anchors with a second `-1`), `slug`, `plainSlug` (links written without the Polish letters find their heading); the section kept in view while the images above it load (5 s or the reader's move), `imageSize` to keep their room | 5, 8 |
| `Toolbar.tsx` | `Toolbar` (one line, groups, » for what does not fit, the kept groups never), `ToolButton`, `Seg` (the segment of the mode), `ToolPalette` (the palette, upright; `tools`, or `groups` with a rule between them: `paletteGroups`), `toolOf` (a command as a button) | 6, 7 |
| `Status.tsx` | `StatusButton` (a choice of the status bar, its menu upwards: `choices`, or `entries` with heads, choices with a note and actions; `filter` with words, `?`, `*`; `open`/`onOpen` for a menu command), `matchWords`, `filterEntries`; `MenuButton` (a button with a menu downwards, for a panel's head) | 8, 10 |
| `followText.ts` | `followText(page, view)`: the drawing of a Markdown goes with the text edited beside it (CodeMirror), by the marks `<span data-line>` before its blocks | |
| `gestures.ts` | `usePointerGestures(el, handlers, opts)` (the element from a callback ref): two fingers pinch and move with any tool and stop what the first began, hold 500 ms, tap and double tap, the wheel, a drag, a swipe; the browser's `dblclick` after a finger's double tap stopped when there is an `onDoubleTap` (`keepDoubleClick` to keep it); `GestureCore` (the same without the page, tested) | 11 |
| `Icons.tsx` | `Icon` (24 × 24, `currentColor`, SELtrace's set), `extraIcons` for a program's own | 6 |
| `About.tsx` | `About`: Help › About, the same window in every program (`about/README.md`): logo, name, version, description, the license in two sentences with its text, the latest version on GitHub with the update action and what changed in it, what changed in this version; `.about-*` in `shell.css` | 5, 16 |
| `Confirm.tsx` | `Confirm` (a question in the window of About: title, text, the answers left to right, the primary one in the accent colour with the focus, a `danger` one in `--danger`; Escape and a click beside it are its `cancel`, before the program's own listeners; `role=alertdialog`, over every window, `z-index` 1100), `useConfirm()` (`{ ask, dialog, open }`: `await ask(q)` answers the button's id; one question at a time), `unsavedQuestion({ name, lang, text, readOnly })` (Cancel / Don't save / Save; `readOnly`: why it cannot be saved, Save left out), `overwriteQuestion({ name, lang, text })` (Cancel / Replace), `CONFIRM_TEXTS` (Polish, English), `confirmLang`; `.confirm-*` in `shell.css` | 16 |
| `unsaved.ts` | without React: `guardUnsaved({ dirty, ask, save, go })` (no changes: the action at once; Cancel: nothing; Don't save: the action; Save: `save(then)` and the action, `false` from it leaves the action, `SAVE_LATER` when it saves later through a Save as window and calls `then` itself), `isDirty(base, now)`, `writeAsking(write, confirmOverwrite, overwrite?, conflict?)` (a write refused as there already, by default HTTP 409 `isConflict`, asked and done again with `overwrite: true`), `guardUnload(dirty)` (beforeunload: the browser asks while `dirty()`; answers the remover) | 16 |
| `store.ts` | `storage(prefix)`: `stored` / `store` in localStorage (kept by the server too once the page called `loadPrefs`) | 14 |
| `prefs.ts` | `loadPrefs({ prefixes, headers?, url? })`: awaited before the page is drawn; the server's choices (`server/prefs.ts`, `GET /api/prefs`) put into localStorage, keys under the prefixes it does not have taken out; the first run (no file yet, `fresh`) sends the browser's old choices instead; afterwards every `setItem` / `removeItem` / `clear` of localStorage under the prefixes is sent (`PUT`, 300 ms after the last one, at once when the page goes); no answer in 1.5 s: the page as before, on the browser's copy; `reconcile`, `ownEntries` | 12, 14 |
| `ServerGone.tsx` | `connectAlive(url, { graceMs, retryMs })` (an `EventSource` watched: broken over 2 s "down", open again "up", a stream given up by the browser opened again every 3 s with the page's listeners, another `event: boot` id "restarted"; one state per page: `aliveState`, `onAlive`, `useServerAlive`), `ServerGone` (`lang`, `text`, `quiet`; the banner `.server-gone` at the top, `role=alert`, Reload when restarted), `SERVER_GONE_TEXTS` | 10, 14 |
| `shell.css` | `--hit` (32 px, 44 px for a coarse pointer), the menu bar, the menus, the tooltip, the rail and its marks, the panel, the manual, the toolbar, the palette, the status bar's choices (`--hit` high), the menu button; hover effects only under `(hover: hover)` | 3, 11 |

Not here yet (taken from SELtrace when the first program needs them): the layers panel with
its two tabs and colour sets (`Panels.tsx`, `appearance.ts`), the settings window with tabs
(`Setup.tsx`), the row of a tool.

## Tests

`shell/*.test.ts` (vitest, run by the `npm test` of every program that has the submodule: its `src/**/*.test.ts`): the keys (Shift, places, names,
aliases, chords, fields, the controls' own keys, greyed commands, an open menu or window and the
F keys under it, rule 1), the Markdown (anchors, nested lists, `<img>`, links between documents),
what scrolls the manual, the status filter, the palette's groups, the gestures (and the double
click after a double tap). In Start View:
`src/client/commands.test.ts`, `e2e/window.test.ts` (Chromium with a mouse and on a tablet:
every submenu, 44 px targets, the held finger's tooltip on a button and a menu item, the panel
over the document, the fold into ☰, the keys stepping aside for an open menu and an open
`<dialog>`, not for a closed one).

## Changes

- **shell 2.6, 2026-12-12** — two gaps of the family (docs/testy-manualne-wspolne.md W-03, W-04):
  - the page's choices kept across starts: `prefs.ts` with the server's `server/prefs.ts`. The
    address of most programs changes at every start (`--port 0`) and localStorage is per address:
    a theme or a language chosen was gone at the next start. Now the server keeps them in
    `prefs.json` of its folder; the page fills localStorage from it before it is drawn, so
    `storage()` and a program's own `localStorage.getItem` need no change. In a program, two lines:

    ```ts
    // src/server: after the guard
    registerPrefs(app, { file: path.join(cacheHome(), "prefs.json") });
    // src/client/main.tsx: the page drawn once the choices are in
    loadPrefs({ prefixes: ["fits-view."] }).finally(() => createRoot(root).render(<App />));
    ```

    A value read at the import of a module (before `main.tsx` runs) would miss the server's
    copy: read them in the components or in `main.tsx`'s callback.
  - the server gone: `ServerGone.tsx`. `connectAlive("/api/alive")` in place of
    `new EventSource("/api/alive")` (its `addEventListener`, `close` as before), `<ServerGone
    lang={lang} />` once on the page; `.server-gone` in `shell.css`. What to take out of a program
    with it: its own `onerror` on the stream that only said "lost", its own banner when it says
    the same (Start View's `lost`: `text` keeps its own words; SELforge's cover with its backup
    stays its own).

- **shell 2.5, 2026-12-12** — `Confirm.tsx` and `unsaved.ts` (from MORSE Editor's own question
  window and `src/client/unsaved.ts`): a question in the family's window, Save / Don't save /
  Cancel before an action that would drop unsaved changes, Replace / Cancel before a write over
  a file (the server answering 409 without `overwrite: true`), closing the page with changes
  asked by the browser; their tests `Confirm.test.ts`, `unsaved.test.ts`. `WINDOW_OPEN` and
  `KEEP_PANEL` count `[role=alertdialog]` as a window (the keys step aside, the panel stays). What
  to take out of a program with it: its own question window and its styles, its `beforeunload`
  listener (`useEffect(() => guardUnload(() => dirty), [])`), its copy of the guard and of
  `writeAsking`; what is only the program's (the document's file, its Save as window, its mark of
  a changed document) stays.

- **shell 2.4, 2026-12-11** — `About.tsx`: a program of its own license (docs/about.json
  `"license": "GPL-3.0-only"`, CAD View) has the GPL's two sentences instead of the freeware ones
  (`licenseSentences`), and its own LICENSE is the text opened (`about/README.md`).
- **shell 2.3, 2026-12-10** — `About.tsx` (Help › About of every program, from `GET /api/about`
  of `about/server/about.ts`; its tests `About.test.ts`), the classes `.about-back`,
  `.about-window`, `.about-*` in `shell.css`. What to take out of a program with it: its own
  About window, its texts and styles; the command `help.about` stays and opens `<About>`.
- **shell 2.2, 2026-11-24** — the panel's handle no longer covers the panel's own controls at
  its left edge (SELscope: the ☆ pins of SFR could not be clicked): 10 px across the edge for a
  mouse; for a finger the whole `--hit`, but over the document beside the panel (6 px over the
  panel). CSS only.
- **shell 2.1, 2026-11-24** — what the programs missed when they came to shell 2:
  - keys over a control (Photo View, Part View, FITS View): `controlKeeps` — a slider
    (`input[type=range]`) keeps its arrows, Home, End, PageUp, PageDown; a `select` those, Space,
    Enter and its letters (it is no field of text any more: `isTextField` says no, its Delete
    and Escape are the commands'); a check box or a radio Space. Their other plain keys, the
    Ctrl/Alt combinations and the F keys go to the commands (after a click on "Grid", G toggles
    the grid);
  - F keys under a menu or a window (SELscope): while `aside`, a command's F key is eaten
    (`shortcutOf` gives `run: false`), so F5 does not reload the page; other keys go on as before;
  - `keysAside` (SELect): a closed `<dialog>`, even with `role="dialog"`, is no window
    (`WINDOW_OPEN`);
  - chords (SELforge): `keyLabel` writes each press ("Ctrl+K Ctrl+ArrowLeft" → "Ctrl+K Ctrl+←"),
    so `keysOf`, the menus and `checkRegistry` take a chord whole ("Ctrl+K Ctrl+S" is not
    "Ctrl+S"); `shortcutOf`/`bindShortcuts` do not press a chord (shell 2 took its last press for
    a single key); `isChord`, `isFKey`;
  - `ToolPalette` `groups` with a rule between them, `paletteGroups` (PDF View), `.palette-group`;
  - `usePointerGestures` (PDF View): the browser's `dblclick` after a finger's or a pen's double
    tap is stopped when there is an `onDoubleTap` (it had it already), a mouse's never;
    `keepDoubleClick` to let it go on;
  - `HelpPanel` (GED View): another document from its top and the jump to a section (again as
    the images load) scroll the nearest box around the manual that scrolls (`scrollerOf`), not
    `.panel-body` by name; `scroller` to name another.

  What to take out of the programs with it:

  - **Photo View** `App.tsx`: in `bindShortcuts`' `aside` the part for `input[type="range"]`
    (`… || (… matches('input[type="range"]') && !passesField(comboOf(e)))`); `.dialog-back`
    stays (its own windows), so `aside: (e) => keysAside(e) || !!document.querySelector(".dialog-back")`;
    `comboOf`, `passesField` out of the import; the comment "to go into shell/commands.ts".
  - **Part View** `App.tsx`: nothing has to go. `unfocus` after the colour set's `select` stays
    if G is to toggle the grid right after a choice (a `select` keeps its letters); its comment
    ("a select is one") now reads "a select keeps its letters".
  - **PDF View** `styles.css`: the rules `.palette [data-command="tool.measure"]`,
    `.palette [data-command="tool.pen"]` and their `::before`; `App.tsx`: `ToolPalette`
    `groups={paletteGroups(TOOLS, (x) => x.group, (x) => …)}` instead of `tools`;
    `CanvasView.tsx`: `TOUCH_CLICK_MS`, `touchAt` (the ref and `touchAt.current = performance.now()`
    in `onPointerDown`) and the time test in `onDoubleClick` (it calls `doubleAt(e)` straight; its
    comment "a finger's double tap is the gestures'" holds).
  - **SELforge** `commands.ts`: `chordLabel` (shell's `keyLabel`) and `withChords` (`buildMenus`
    alone, `App.tsx`); `commands.test.ts`: `single` (the registry with its chords to
    `checkRegistry`), `withChords` in the menus' test.
  - **SELscope** `App.tsx`: the `aside` of `bindShortcuts` and its comment (shell's default does
    it; `inFields` stays); `comboOf`, `keysOf` out of the import.
  - **GED View** `App.tsx`: `helpBox` and its effect (the scroll to the top), the `ref` on
    `.help-body` (the box stays: it is what scrolls).
  - **SELect** `App.tsx`: `{ aside: (e) => keysAside(e) && !passesField(comboOf(e)) }`, so
    `bindShortcuts(() => ref.current)` (shell's default), `comboOf`, `keysAside`, `passesField`
    out of the import; `commands.test.ts` the same `opts`. Under an open window Ctrl+S and the
    like then step aside too, the F keys are eaten; to keep Ctrl+S there, the `aside` stays.
- **shell 2, 2026-11-24** — what the eleven programs added in their `shell-extra/`, once:
  - keys: `comboOf` keeps Shift with a letter under Ctrl or Alt (Ctrl+Shift+Z is not Ctrl+Z),
    reads Ctrl+Shift+digit and Ctrl+` by place, names keys as the menus do (←, Space, Esc);
    `keyLabel`; `Command.also`; `bindShortcuts` takes options (`aside`, `inFields`), steps
    aside for an open menu, a window and `data-own-keys`, lets Ctrl/Alt combinations and F keys
    through a field of text (check boxes and radios are no fields), eats a greyed command's key;
  - `Command.tip` in the menu item's tooltip; `MenuBar` `nameRoom`; the fold measures the
    menus' buttons, not the bar's scroll width (an open menu made it fold too soon);
  - `Tip.tsx`: any touch puts a tooltip away (a quick tap after a hold left it for good),
    `TipButton`/`TipLink` keep the caller's handlers, `TipSpan`, `holdTitles`;
  - `Rail`: `mark`, `lower`, `group`, `onOpen(id, { tab, shiftKey })`, `aria-disabled` with a
    reason; `SidePanel`: `KEEP_PANEL` and `[data-keep-panel]`, `hidden`;
  - `StatusButton`: entries with heads and actions, a filter, `open`/`onOpen`; `MenuButton`;
  - `Help.tsx`: anchors without the Polish letters, an HTML `<img>`, nested lists (an indented
    first item lost the list) and code in them, `docs` with links between them, the section
    kept in view while images load, `imageSize`;
  - `gestures.ts` (`usePointerGestures`), `ToolPalette`;
  - `shell.css`: `.status-choice` `--hit` high (44 px for a finger, was 40), the styles of the
    new parts.
- **shell 1, 2026-11-24** — the first: the registry of commands, the menu bar, the tooltip,
  the rail and its panel, the Help panel, the toolbar, the status bar's choice, the icons,
  `--hit`.
