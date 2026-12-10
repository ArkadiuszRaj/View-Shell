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

```sh
git submodule add git@github.com:ArkadiuszRaj/View-Shell.git src/view-shell
git submodule update --init          # after a clone of the program
git -C src/view-shell pull && git add src/view-shell   # a newer View-Shell
```

The tests (`shell/*.test.ts`, `upgrade/server/*.test.ts`) run with the tests of every program
that has the submodule (its vitest takes `src/**/*.test.ts`).

Taken over from View-Launcher (Start View) on 2026-12-10, where its history is (`shell/`,
`upgrade/`, `docs/manifest-interfejsu.md` up to commit 065e1cd).
