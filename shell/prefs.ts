// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The page's choices kept by the program's server (server/prefs.ts), not only by the browser.
// localStorage is per address, and the address of most programs (http://127.0.0.1:<port>)
// changes at every start: a theme or a language chosen there was gone at the next start.
// loadPrefs, awaited before the page is drawn (main.tsx), puts the server's choices into
// localStorage, so what reads localStorage (storage() of store.ts, a program's own
// localStorage.getItem) finds them at once; then every write of the page under the program's
// prefixes goes to the server too. localStorage stays the quick copy, and the only one when the
// server cannot be asked.
//
//   loadPrefs({ prefixes: ["fits-view."] }).finally(() => createRoot(root).render(<App />));
//   loadPrefs({ prefixes: ["start-view."], headers: { "X-Key": key } })
//
// The first run with it (no file on the server yet: fresh) sends what localStorage had under
// the prefixes: the choices made before are kept. Afterwards the server's copy is the one: a
// key it does not have is taken out of localStorage (another program on the same port once, or
// a choice removed in another start). Only the keys under the prefixes are ever sent: another
// program that had this port before keeps its own out.

export interface LoadPrefsOptions {
  /** the beginnings of the program's keys in localStorage, e.g. "fits-view." */
  prefixes: string[];
  /** "/api/prefs" by default (a program's key in the query, if it is asked there) */
  url?: string;
  /** what every request of the page carries (a key) */
  headers?: Record<string, string>;
  /** the longest wait for the server before the page is drawn without it (1500 ms) */
  timeoutMs?: number;
  /** a longer value stays in the browser only (64 KiB) */
  maxValue?: number;
  /** for the tests */
  storage?: Storage;
  fetch?: typeof fetch;
  /** the time a change waits for the next one before it is sent (300 ms) */
  delayMs?: number;
}

export interface PrefsLink {
  /** sends what waits now (the page is leaving) */
  flush(): void;
  /** the mirror taken off (the tests) */
  uninstall(): void;
  /** the server answered: its copy is used */
  synced: boolean;
}

/** a key of the program's */
export const ownKey = (key: string, prefixes: string[]) => prefixes.some((p) => key.startsWith(p));

/** the keys of the program's in a storage, with their values */
export function ownEntries(s: Storage, prefixes: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k === null || !ownKey(k, prefixes)) continue;
    const v = s.getItem(k);
    if (v !== null) out[k] = v;
  }
  return out;
}

/**
 * What the page is to do with the server's answer: the keys localStorage is to have and lose,
 * and what to send (the first run: the old choices of the browser).
 */
export function reconcile(local: Record<string, string>, server: Record<string, string>, fresh: boolean, maxValue = 64 * 1024): {
  set: Record<string, string>;
  remove: string[];
  send: Record<string, string>;
} {
  if (fresh) {
    const send: Record<string, string> = {};
    for (const [k, v] of Object.entries(local)) if (v.length <= maxValue) send[k] = v;
    return { set: {}, remove: [], send };
  }
  const set: Record<string, string> = {};
  for (const [k, v] of Object.entries(server)) if (local[k] !== v) set[k] = v;
  // a value too long for the server stays the browser's own
  const remove = Object.keys(local).filter((k) => !(k in server) && local[k].length <= maxValue);
  return { set, remove, send: {} };
}

let installed: PrefsLink | undefined;

export async function loadPrefs(o: LoadPrefsOptions): Promise<PrefsLink> {
  const url = o.url ?? "/api/prefs";
  const doFetch = o.fetch ?? fetch.bind(globalThis);
  const maxValue = o.maxValue ?? 64 * 1024;
  let s: Storage | undefined;
  try {
    s = o.storage ?? localStorage;
  } catch {
    s = undefined; // the browser refuses it: nothing to fill, nothing to mirror
  }
  const link: PrefsLink = { flush() {}, uninstall() {}, synced: false };
  if (!s) return link;
  const store = s;
  const headers = { ...(o.headers ?? {}) };

  // the changes waiting to be sent: key → value, null for removed
  let pending: Record<string, string | null> = {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const send = (body: Record<string, string | null>, keepalive = false) => {
    if (!Object.keys(body).length) return;
    void doFetch(url, { method: "PUT", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive }).catch(() => {
      // the server is gone: the browser's copy stays
    });
  };
  const flush = (keepalive = false) => {
    clearTimeout(timer);
    timer = undefined;
    const body = pending;
    pending = {};
    send(body, keepalive);
  };
  const queue = (key: string, value: string | null) => {
    if (!ownKey(key, o.prefixes)) return;
    if (value !== null && value.length > maxValue) return;
    pending[key] = value;
    clearTimeout(timer);
    timer = setTimeout(() => flush(), o.delayMs ?? 300);
  };

  // the server's copy, before the page is drawn
  try {
    const ctl = typeof AbortController === "function" ? new AbortController() : undefined;
    const t = setTimeout(() => ctl?.abort(), o.timeoutMs ?? 1500);
    const r = await doFetch(url, { headers, cache: "no-store", signal: ctl?.signal });
    clearTimeout(t);
    if (r.ok) {
      const body = (await r.json()) as { prefs?: Record<string, string>; fresh?: boolean };
      const plan = reconcile(ownEntries(store, o.prefixes), body.prefs ?? {}, !!body.fresh, maxValue);
      try {
        for (const [k, v] of Object.entries(plan.set)) store.setItem(k, v);
        for (const k of plan.remove) store.removeItem(k);
      } catch {
        // full: the page reads the server's choices where it could put them
      }
      send(plan.send);
      link.synced = true;
    }
  } catch {
    // no answer in time: the browser's copy, written through from now on all the same
  }

  // every later write of the page under the prefixes, sent too
  const proto = Object.getPrototypeOf(store) as Storage;
  const orig = { setItem: proto.setItem, removeItem: proto.removeItem, clear: proto.clear };
  installed?.uninstall();
  proto.setItem = function (this: Storage, key: string, value: string) {
    orig.setItem.call(this, key, value);
    if (this === store) queue(String(key), String(value));
  };
  proto.removeItem = function (this: Storage, key: string) {
    orig.removeItem.call(this, key);
    if (this === store) queue(String(key), null);
  };
  proto.clear = function (this: Storage) {
    const gone = this === store ? Object.keys(ownEntries(this, o.prefixes)) : [];
    orig.clear.call(this);
    for (const k of gone) queue(k, null);
  };
  const onHide = () => flush(true);
  if (typeof addEventListener === "function") addEventListener("pagehide", onHide);
  link.flush = () => flush(true);
  link.uninstall = () => {
    proto.setItem = orig.setItem;
    proto.removeItem = orig.removeItem;
    proto.clear = orig.clear;
    if (typeof removeEventListener === "function") removeEventListener("pagehide", onHide);
    clearTimeout(timer);
    if (installed === link) installed = undefined;
  };
  installed = link;
  return link;
}
