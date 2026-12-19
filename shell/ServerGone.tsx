// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The program's server gone, said on the page. Every page holds the stream /api/alive (by it the
// server knows a page is open: server/awake.ts); when the server is killed, crashes or stops,
// the stream breaks, and without this the page went on looking alive while its commands vanished.
// connectAlive opens the stream in place of `new EventSource(url)` and watches it:
// - broken for longer than graceMs (2 s: a reload, a short hiccup are no news): "down", the
//   banner <ServerGone> says the server has stopped and to start the program again;
// - back on the same address (the computer slept, the network came back, the program was started
//   again on the same port): "up", the banner goes by itself; a stream the browser gave up
//   (refused, not an event stream) is opened again every retryMs (3 s);
// - a stream that sends `event: boot` with an id of the server's run (SELforge's): another id
//   after the reconnection is another run of the server, whose state the page does not know:
//   "restarted", the banner offers Reload.
// The page's own listeners (addEventListener) are kept across the reconnections. One state per
// page, read by useServerAlive() / onAlive(); awake.ts counts the stream as before.
//
//   const alive = connectAlive("/api/alive");             // in an effect, alive.close() at its end
//   alive.addEventListener("state", ask);
//   <ServerGone lang={lang} />                            // once, anywhere on the page

import { useSyncExternalStore } from "react";

export type AliveState = "up" | "down" | "restarted";

export interface AliveOptions {
  /** the time a broken stream may take to come back before the page says so (2000 ms) */
  graceMs?: number;
  /** the time between the attempts once the browser gave the stream up (3000 ms) */
  retryMs?: number;
  /** for the tests */
  EventSource?: new (url: string) => EventSource;
}

export interface AliveLink {
  addEventListener(type: string, fn: (e: MessageEvent) => void): void;
  removeEventListener(type: string, fn: (e: MessageEvent) => void): void;
  close(): void;
  /** the stream open now */
  readonly source: EventSource;
}

let state: AliveState = "up";
const listeners = new Set<(s: AliveState) => void>();
let leaving = false;
if (typeof addEventListener === "function") {
  // the page itself going (reload, closed): the stream's end is no news
  addEventListener("pagehide", () => (leaving = true));
  addEventListener("pageshow", () => (leaving = false));
}

function setState(s: AliveState): void {
  if (s === state) return;
  // another run of the server stays told until the page is reloaded
  if (state === "restarted" && s !== "restarted") return;
  state = s;
  for (const f of listeners) f(s);
}

/** the server's state as the page sees it */
export const aliveState = (): AliveState => state;

/** told of every change of the state; answers the remover */
export function onAlive(fn: (s: AliveState) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

/** the state again "up" (the tests) */
export function resetAlive(): void {
  state = "up";
  leaving = false;
  for (const f of listeners) f(state);
}

/** `new EventSource(url)` that tells the page when the server is gone and when it is back */
export function connectAlive(url: string, o: AliveOptions = {}): AliveLink {
  const ES = o.EventSource ?? EventSource;
  const graceMs = o.graceMs ?? 2000;
  const retryMs = o.retryMs ?? 3000;
  const own = new Map<string, Set<(e: MessageEvent) => void>>();
  let closed = false;
  let grace: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let boot: string | null = null;
  let es: EventSource;

  const onOpen = () => {
    clearTimeout(grace);
    grace = undefined;
    setState("up");
  };
  const onBoot = (e: Event) => {
    const b = String((e as MessageEvent).data);
    if (boot === null) boot = b;
    else if (b !== boot) setState("restarted");
  };
  const onError = () => {
    if (closed) return;
    if (grace === undefined && !leaving)
      grace = setTimeout(() => {
        grace = undefined;
        if (!closed && !leaving && es.readyState !== 1) setState("down");
      }, graceMs);
    // given up by the browser (refused, not an event stream): opened again here
    if (es.readyState === 2 && retry === undefined)
      retry = setTimeout(() => {
        retry = undefined;
        if (!closed) open();
      }, retryMs);
  };
  const open = () => {
    es = new ES(url);
    es.addEventListener("open", onOpen);
    es.addEventListener("boot", onBoot);
    es.addEventListener("error", onError);
    for (const [type, fns] of own) for (const fn of fns) es.addEventListener(type, fn as EventListener);
  };
  open();

  return {
    addEventListener(type, fn) {
      if (!own.has(type)) own.set(type, new Set());
      own.get(type)!.add(fn);
      es.addEventListener(type, fn as EventListener);
    },
    removeEventListener(type, fn) {
      own.get(type)?.delete(fn);
      es.removeEventListener(type, fn as EventListener);
    },
    close() {
      closed = true;
      clearTimeout(grace);
      clearTimeout(retry);
      es.close();
    },
    get source() {
      return es;
    },
  };
}

/** the server's state, for a component */
export function useServerAlive(): AliveState {
  return useSyncExternalStore(onAlive, aliveState, () => "up");
}

export const SERVER_GONE_TEXTS = {
  en: {
    gone: "The program's server has stopped: start it again from the menu or Start View.",
    waiting: "The page will connect again by itself if the server comes back.",
    restarted: "The program's server was started again: reload the page to go on.",
    reload: "Reload",
    offline: "The program's server does not answer, so this was not done: try again once it is back.",
  },
  pl: {
    gone: "Serwer programu przestał działać: uruchom go ponownie z menu albo ze Start View.",
    waiting: "Strona połączy się sama, gdy serwer wróci.",
    restarted: "Serwer programu uruchomiono ponownie: wczytaj stronę jeszcze raz, żeby pracować dalej.",
    reload: "Wczytaj ponownie",
    offline: "Serwer programu nie odpowiada, więc tego nie zrobiono: spróbuj ponownie, gdy wróci.",
  },
};

/**
 * A command that failed because the server is gone (fetch's own TypeError, "Failed to fetch" /
 * "Load failed", or any failure while the stream says so), said in the page's language; undefined
 * for a failure of another kind (the program says that one). A program shows it in place of the
 * browser's English words, and takes it away once the server is back (onAlive "up"): they stayed
 * after it (A-16 of Mosaic View's manual tests 2026-12-19).
 *
 *   catch (e) { setError(offlineText(e, lang) ?? (e as Error).message) }
 */
export function offlineText(e: unknown, lang?: string): string | undefined {
  const network = e instanceof TypeError && /fetch|load failed|network/i.test(e.message);
  if (!network && state === "up") return undefined;
  return SERVER_GONE_TEXTS[/^pl\b/i.test(lang ?? "") ? "pl" : "en"].offline;
}

export interface ServerGoneProps {
  /** "pl" or "en" (another: English) */
  lang?: string;
  /** the state shown (by default the page's: useServerAlive) */
  state?: AliveState;
  /** a text of the program's own for "down" (Start View: its own name) */
  text?: string;
  /** nothing said for now (the program stops and starts itself on purpose: an update) */
  quiet?: boolean;
}

/** the banner at the bottom of the page, over its status bar, while the server is gone (at the top it
 *  hid the toolbar and the Help button: A-15 of Mosaic View's manual tests) */
export function ServerGone({ lang, state: given, text, quiet }: ServerGoneProps) {
  const seen = useServerAlive();
  const s = given ?? seen;
  if (quiet || s === "up") return null;
  return <ServerGoneBanner lang={lang} state={s} text={text} />;
}

/** the banner itself, for a state */
export function ServerGoneBanner({ lang, state: s, text }: { lang?: string; state: AliveState; text?: string }) {
  const T = SERVER_GONE_TEXTS[/^pl\b/i.test(lang ?? "") ? "pl" : "en"];
  if (s === "up") return null;
  return (
    <div className={`server-gone ${s}`} role="alert" aria-live="assertive">
      {s === "restarted" ? (
        <>
          <span className="server-gone-text">{T.restarted}</span>
          <button type="button" className="server-gone-reload" onClick={() => location.reload()}>
            {T.reload}
          </button>
        </>
      ) : (
        <>
          <span className="server-gone-text">{text ?? T.gone}</span>
          <span className="server-gone-wait">{T.waiting}</span>
        </>
      )}
    </div>
  );
}
