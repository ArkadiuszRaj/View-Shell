// View-Shell/upgrade/client/upgrade.ts: in every program as the submodule src/view-shell
// (upgrade/README.md); not changed in a program.
//
// The offer of a new version, the same file in every viewer of Start View (the server side:
// src/server/upgrade.ts). A small box at the bottom right, above the status bar, in the language of
// the page (<html lang>): "FITS View 1.3 is out" with Upgrade, Later and Skip this version;
// Upgrade fetches and installs it (the progress in the box), then "Start the new version"
// opens the same files in it and closes this one. Without a package for this installation (a
// checkout, a zip) only the link to the release. No React: one call in main.tsx; `headers`:
// what every request of the page carries (SELforge: its X-Token). Help › About's update action
// (shell/About.tsx) sends the event "view-shell:upgrade": the box shows the release, even a
// skipped one, and an installable one starts at once.

interface State {
  version: string;
  install: string;
  latest?: { tag: string; version: string; url: string; asset?: string; size?: number };
  offer: boolean;
  installable: boolean;
  progress?: { done: number; total: number; ready?: boolean; error?: string; onRestart?: boolean };
}

const TEXTS = {
  en: {
    out: (name: string, v: string) => `${name} ${v} is out`,
    yours: (v: string) => `you have ${v}`,
    upgrade: "Upgrade",
    upgradeT: (mb: string) => `Fetch it (${mb} MB), check it against the SHA-256 of the release and install it`,
    later: "Later",
    skip: "Skip this version",
    release: "What is new",
    fetching: (pct: string) => `Fetching… ${pct}`,
    installing: "Installing…",
    ready: (v: string) => `${v} is installed`,
    fetched: (v: string) => `${v} is fetched`,
    fetchedT: "Installing: this window closes, the installer runs, the new version opens",
    unsaved: "Save the changed files: then it installs (this window closes, the new version opens)",
    installNow: "Install now",
    restart: "Start the new version",
    restartT: "The same files in the new version, in a new window; this one closes",
    failed: (e: string) => `The upgrade failed: ${e}`,
    manual: "Update it the way it was installed (a checkout: git pull, make).",
    close: "Close",
  },
  pl: {
    out: (name: string, v: string) => `Jest ${name} ${v}`,
    yours: (v: string) => `masz ${v}`,
    upgrade: "Aktualizuj",
    upgradeT: (mb: string) => `Pobierz (${mb} MB), sprawdź sumą SHA-256 wydania i zainstaluj`,
    later: "Później",
    skip: "Pomiń tę wersję",
    release: "Co nowego",
    fetching: (pct: string) => `Pobieram… ${pct}`,
    installing: "Instaluję…",
    ready: (v: string) => `Zainstalowana ${v}`,
    fetched: (v: string) => `Pobrana ${v}`,
    fetchedT: "Instaluję: to okno się zamknie, instalator zadziała, otworzy się nowa wersja",
    unsaved: "Zapisz zmienione pliki: wtedy się zainstaluje (to okno się zamknie, otworzy się nowa wersja)",
    installNow: "Zainstaluj teraz",
    restart: "Uruchom nową wersję",
    restartT: "Te same pliki w nowej wersji, w nowym oknie; to okno się zamknie",
    failed: (e: string) => `Aktualizacja nie powiodła się: ${e}`,
    manual: "Zaktualizuj tak, jak była zainstalowana (repozytorium: git pull, make).",
    close: "Zamknij",
  },
};

const CSS = `
.upgrade-box{position:fixed;right:16px;bottom:44px;z-index:10000;max-width:340px;padding:12px 14px;border-radius:8px;
  background:var(--panel,#1d2a3d);color:var(--text,#e2e8f0);border:1px solid var(--brand,#12afa4);
  box-shadow:0 6px 24px rgba(0,0,0,.35);font:13px/1.4 system-ui,sans-serif}
.upgrade-box b{color:var(--strong,var(--text,#fff))}
.upgrade-box .upgrade-sub{color:var(--dim,#94a3b8);font-size:12px;margin-top:2px}
.upgrade-box .upgrade-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;align-items:center}
.upgrade-box button{font:inherit;padding:4px 10px;border-radius:5px;border:1px solid var(--line,#2e3d55);
  background:transparent;color:inherit;cursor:pointer}
.upgrade-box button.primary{background:var(--brand,#12afa4);border-color:var(--brand,#12afa4);color:var(--on-accent,#0b1b1a)}
.upgrade-box button:disabled{opacity:.6;cursor:default}
.upgrade-box a{color:var(--brand,#12afa4)}
.upgrade-box .upgrade-x{position:absolute;top:4px;right:6px;border:0;padding:2px 6px;color:var(--dim,#94a3b8)}
.upgrade-box .upgrade-err{color:var(--error,#ff8a80);margin-top:6px}
`;

/** how often the page asks the server again: the server looks at GitHub every 5 minutes */
const POLL_MS = 5 * 60000;

/** the event of Help › About's update action (shell/About.tsx sends it) */
export const UPGRADE_EVENT = "view-shell:upgrade";

/** the box of the offer, for the application named `name` (FITS View) */
// unsaved: the page has changes not saved (a Windows upgrade, fetched, runs its installer at once
// and closes the window: not while they would be lost)
export function mountUpgrade(name: string, opts: { post?: (url: string, body?: unknown) => Promise<unknown>; headers?: Record<string, string>; unsaved?: () => boolean } = {}): void {
  let going = false;
  let st: State | null = null;
  let hidden = false;
  /** asked for by Help › About: shown even when not offered (skipped, checks off) */
  let asked = false;
  let busy = false;
  let error = "";
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.appendChild(style);
  const box = document.createElement("div");
  box.className = "upgrade-box";
  box.setAttribute("role", "status");
  // a touch on it does not put the side panel away (shell/Rail.tsx: KEEP_PANEL)
  box.dataset.keepPanel = "";
  box.hidden = true;
  document.body.appendChild(box);

  const L = () => (/^pl\b/i.test(document.documentElement.lang || navigator.language) ? TEXTS.pl : TEXTS.en);
  const post = async (url: string, body?: unknown) => {
    if (opts.post) return opts.post(url, body);
    const r = await fetch(url, { method: "POST", headers: { ...opts.headers, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j as { error?: string }).error ?? `${r.status}`);
    return j;
  };
  const el = (tag: string, props: Record<string, unknown> = {}, ...kids: (Node | string)[]) => {
    const e = document.createElement(tag);
    Object.assign(e, props);
    e.append(...kids);
    return e;
  };

  const render = () => {
    const s = st;
    const p = s?.progress;
    const show = !!s?.latest && !hidden && (s.offer || asked || (!!p && !p.error) || !!p?.ready || !!error);
    box.hidden = !show;
    if (!show || !s?.latest) return;
    const t = L();
    const v = s.latest.version;
    const mb = s.latest.size ? (s.latest.size / 1048576).toFixed(0) : "?";
    box.replaceChildren();
    box.append(el("button", { className: "upgrade-x", title: t.close, textContent: "×", onclick: () => ((hidden = true), render()) }));
    if (p?.ready) {
      if (p.onRestart) {
        // Windows: fetched; the installer runs once this one is gone, so it goes at once
        const wait = !going && !!opts.unsaved?.();
        box.append(el("div", {}, el("b", { textContent: t.fetched(v) })), el("div", { className: "upgrade-sub", textContent: wait ? t.unsaved : t.fetchedT }));
        if (wait) box.append(el("div", { className: "upgrade-row" }, el("button", { className: "primary", textContent: t.installNow, onclick: () => void go() })));
        else void go();
        const err = error;
        if (err) box.append(el("div", { className: "upgrade-err", textContent: t.failed(err) }));
        return;
      }
      box.append(el("div", {}, el("b", { textContent: t.ready(v) })));
      box.append(el("div", { className: "upgrade-row" }, el("button", { className: "primary", textContent: t.restart, title: t.restartT, onclick: restart }), el("button", { textContent: t.later, onclick: () => ((hidden = true), render()) })));
      return;
    }
    box.append(el("div", {}, el("b", { textContent: t.out(name, v) })), el("div", { className: "upgrade-sub", textContent: t.yours(s.version) }));
    const row = el("div", { className: "upgrade-row" });
    if (p && !p.error) {
      const pct = p.total ? `${Math.floor((100 * p.done) / p.total)}%` : "";
      row.append(el("button", { className: "primary", disabled: true, textContent: p.total && p.done >= p.total ? t.installing : t.fetching(pct) }));
    } else if (s.installable) {
      row.append(el("button", { className: "primary", disabled: busy, textContent: t.upgrade, title: t.upgradeT(mb), onclick: start }));
      row.append(el("button", { textContent: t.later, onclick: () => ((hidden = true), render()) }));
      row.append(el("button", { textContent: t.skip, onclick: skip }));
    } else {
      box.append(el("div", { className: "upgrade-sub", textContent: t.manual }));
      row.append(el("button", { textContent: t.skip, onclick: skip }));
    }
    row.append(el("a", { href: s.latest.url, target: "_blank", rel: "noopener", textContent: t.release }));
    box.append(row);
    const err = error || p?.error;
    if (err) box.append(el("div", { className: "upgrade-err", textContent: t.failed(err) }));
  };

  let timer: ReturnType<typeof setTimeout> | undefined;
  const poll = async (again = 0) => {
    clearTimeout(timer);
    try {
      const r = await fetch("/api/upgrade", { headers: opts.headers });
      if (r.ok) st = (await r.json()) as State;
    } catch {
      // the server is gone (restarting): nothing to show
    }
    render();
    const p = st?.progress;
    // quick while fetching; the first look at GitHub takes a moment after the start
    if (p && !p.error && !p.ready) timer = setTimeout(() => void poll(), 500);
    // fetched for Windows, waiting for the files to be saved
    else if (p?.ready && p.onRestart && !going) timer = setTimeout(() => void poll(), 1000);
    else if (!st?.latest && again < 6) timer = setTimeout(() => void poll(again + 1), 5000);
    // then as often as the server looks (CHECK_MS of upgrade/server): a new release while it is open
    else timer = setTimeout(() => void poll(), POLL_MS);
  };
  const start = async () => {
    busy = true;
    error = "";
    try {
      st = (await post("/api/upgrade/start")) as State;
    } catch (e) {
      error = (e as Error).message;
    }
    busy = false;
    void poll();
  };
  const skip = async () => {
    error = "";
    try {
      st = (await post("/api/upgrade/settings", { skip: st?.latest?.version })) as State;
      asked = false;
    } catch (e) {
      error = (e as Error).message;
    }
    render();
  };
  const go = async () => {
    if (going) return;
    going = true;
    clearTimeout(timer);
    await restart();
  };
  const restart = async () => {
    try {
      await post("/api/upgrade/restart");
      // an app window opened by the command line may be closed by the page; a tab may not
      setTimeout(() => window.close(), 800);
    } catch (e) {
      error = (e as Error).message;
      render();
    }
  };

  // Help › About: "update"
  window.addEventListener(UPGRADE_EVENT, () => {
    hidden = false;
    asked = true;
    void (async () => {
      if (!st?.latest) await poll(6);
      if (st?.installable && (!st.progress || st.progress.error)) await start();
      else render();
    })();
  });

  // the language of the page may change (View › Language, where a program has it)
  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  void poll();
}
