// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// shell/ServerGone.tsx: the stream /api/alive watched, the banner in both languages
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SERVER_GONE_TEXTS, ServerGone, ServerGoneBanner, aliveState, connectAlive, offlineText, onAlive, resetAlive } from "./ServerGone";

/** an EventSource of the tests: the test opens it, breaks it, sends events */
class FakeES extends EventTarget {
  static all: FakeES[] = [];
  readyState = 0;
  closed = false;
  constructor(public url: string) {
    super();
    FakeES.all.push(this);
  }
  close() {
    this.closed = true;
    this.readyState = 2;
  }
  open() {
    this.readyState = 1;
    this.dispatchEvent(new Event("open"));
  }
  /** broken: the browser tries again (0), or gave it up (2) */
  fail(gaveUp = false) {
    this.readyState = gaveUp ? 2 : 0;
    this.dispatchEvent(new Event("error"));
  }
  send(type: string, data: string) {
    this.dispatchEvent(new MessageEvent(type, { data }));
  }
}
const last = () => FakeES.all[FakeES.all.length - 1];
const opts = { EventSource: FakeES as unknown as new (url: string) => EventSource };

beforeEach(() => {
  vi.useFakeTimers();
  FakeES.all = [];
  resetAlive();
});
afterEach(() => vi.useRealTimers());

describe("connectAlive", () => {
  it("a short break is no news; a longer one: down; the stream back: up", () => {
    const seen: string[] = [];
    const off = onAlive((s) => seen.push(s));
    const link = connectAlive("/api/alive", opts);
    last().open();
    last().fail();
    vi.advanceTimersByTime(1000);
    last().open(); // back within the grace
    vi.advanceTimersByTime(5000);
    expect(aliveState()).toBe("up");
    last().fail();
    vi.advanceTimersByTime(2100);
    expect(aliveState()).toBe("down");
    last().open(); // the server back on the same address (the computer slept)
    expect(aliveState()).toBe("up");
    expect(seen).toEqual(["down", "up"]);
    off();
    link.close();
  });

  it("a stream the browser gave up is opened again, the page's listeners on it", () => {
    const link = connectAlive("/api/alive?k=1", opts);
    const got: string[] = [];
    link.addEventListener("state", (e) => got.push(String(e.data)));
    last().open();
    last().fail(true);
    vi.advanceTimersByTime(2100);
    expect(aliveState()).toBe("down");
    expect(FakeES.all).toHaveLength(1);
    vi.advanceTimersByTime(1000);
    expect(FakeES.all).toHaveLength(2);
    expect(last().url).toBe("/api/alive?k=1");
    last().open();
    expect(aliveState()).toBe("up");
    last().send("state", "x");
    expect(got).toEqual(["x"]);
    link.close();
    expect(last().closed).toBe(true);
  });

  it("another run of the server (its boot id): restarted, until the page is reloaded", () => {
    const link = connectAlive("/api/alive", opts);
    last().open();
    last().send("boot", "run-1");
    last().fail();
    vi.advanceTimersByTime(2500);
    last().open();
    last().send("boot", "run-1");
    expect(aliveState()).toBe("up");
    last().send("boot", "run-2");
    expect(aliveState()).toBe("restarted");
    last().open();
    expect(aliveState()).toBe("restarted");
    link.close();
  });

  it("closed by the page: nothing more said, nothing opened again", () => {
    const link = connectAlive("/api/alive", opts);
    link.close();
    last().fail(true);
    vi.advanceTimersByTime(10_000);
    expect(aliveState()).toBe("up");
    expect(FakeES.all).toHaveLength(1);
  });
});

describe("the banner", () => {
  const html = (p: object) => renderToStaticMarkup(createElement(ServerGone, p));
  it("nothing while the server is up or quiet", () => {
    expect(html({ lang: "en" })).toBe("");
    expect(html({ lang: "en", state: "down", quiet: true })).toBe("");
  });
  it("down: in English and in Polish, a role=alert", () => {
    const en = html({ lang: "en", state: "down" });
    expect(en).toContain('role="alert"');
    expect(en).toContain(SERVER_GONE_TEXTS.en.gone.replace(/'/g, "&#x27;"));
    expect(html({ lang: "pl-PL", state: "down" })).toContain(SERVER_GONE_TEXTS.pl.gone);
    expect(html({ lang: "pl", state: "down", text: "Własny tekst" })).toContain("Własny tekst");
  });
  it("restarted: Reload", () => {
    const pl = renderToStaticMarkup(createElement(ServerGoneBanner, { lang: "pl", state: "restarted" }));
    expect(pl).toContain(SERVER_GONE_TEXTS.pl.restarted);
    expect(pl).toContain(">Wczytaj ponownie</button>");
  });
});

describe("a command failed with the server gone", () => {
  it("said in the page's language, not as the browser's \"Failed to fetch\"; another failure left to the program", () => {
    resetAlive();
    expect(offlineText(new TypeError("Failed to fetch"), "pl-PL")).toBe(SERVER_GONE_TEXTS.pl.offline);
    expect(offlineText(new TypeError("Load failed"), "en")).toBe(SERVER_GONE_TEXTS.en.offline);
    expect(offlineText(new Error("Export failed"), "pl")).toBeUndefined();
    expect(offlineText(new TypeError("x is not a function"), "pl")).toBeUndefined();
  });
});
