// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// shell/prefs.ts: the server's choices into localStorage before the page draws, the page's writes back
import { afterEach, describe, expect, it, vi } from "vitest";
import { loadPrefs, ownEntries, reconcile, type PrefsLink } from "./prefs";

/** a Storage of the tests: its methods on its prototype, as the browser's */
class FakeStorage {
  m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  clear() {
    this.m.clear();
  }
}

/** a server of the tests: its file a map; the requests kept */
function fakeServer(file: Record<string, string> | null, ok = true) {
  const puts: Record<string, string | null>[] = [];
  const f = vi.fn(async (_url: string, init?: RequestInit) => {
    if (!ok) throw new Error("refused");
    if (init?.method === "PUT") {
      const b = JSON.parse(String(init.body)) as Record<string, string | null>;
      puts.push(b);
      file ??= {};
      for (const [k, v] of Object.entries(b)) if (v === null) delete file[k];
      else file[k] = v;
      return new Response(JSON.stringify({ prefs: file }));
    }
    return new Response(JSON.stringify({ prefs: file ?? {}, fresh: file === null }));
  });
  return { fetch: f as unknown as typeof fetch, puts, calls: f };
}

let link: PrefsLink | undefined;
afterEach(() => {
  link?.uninstall();
  link = undefined;
  vi.useRealTimers();
});

describe("reconcile", () => {
  it("the first run sends the browser's old choices", () => {
    expect(reconcile({ "a.t": "1" }, {}, true)).toEqual({ set: {}, remove: [], send: { "a.t": "1" } });
  });
  it("afterwards the server's copy: set what differs, remove what it has not", () => {
    expect(reconcile({ "a.t": "1", "a.old": "x", "a.same": "s" }, { "a.t": "2", "a.same": "s", "a.n": "3" }, false)).toEqual({
      set: { "a.t": "2", "a.n": "3" },
      remove: ["a.old"],
      send: {},
    });
  });
  it("a value too long stays the browser's", () => {
    expect(reconcile({ "a.big": "x".repeat(20) }, {}, false, 10).remove).toEqual([]);
    expect(reconcile({ "a.big": "x".repeat(20) }, {}, true, 10).send).toEqual({});
  });
});

describe("loadPrefs", () => {
  it("a new start on another port: the server's theme and language in localStorage before the page draws", async () => {
    const s = new FakeStorage();
    s.setItem("fits-view.theme", '"dark"');
    s.setItem("other-app.theme", '"x"'); // another program had this port once
    const srv = fakeServer({ "fits-view.theme": '"light"', "fits-view.lang": '"pl"' });
    link = await loadPrefs({ prefixes: ["fits-view."], storage: s as unknown as Storage, fetch: srv.fetch });
    expect(link.synced).toBe(true);
    expect(s.getItem("fits-view.theme")).toBe('"light"');
    expect(s.getItem("fits-view.lang")).toBe('"pl"');
    expect(s.getItem("other-app.theme")).toBe('"x"');
    expect(srv.puts).toEqual([]); // filling it sent nothing back
  });

  it("the first run with it moves the old choices of the browser to the server", async () => {
    const s = new FakeStorage();
    s.setItem("ged-view.theme", '"light"');
    s.setItem("someone.else", "1");
    const srv = fakeServer(null);
    link = await loadPrefs({ prefixes: ["ged-view."], storage: s as unknown as Storage, fetch: srv.fetch });
    expect(srv.puts).toEqual([{ "ged-view.theme": '"light"' }]);
  });

  it("the page's writes under its prefixes go to the server, together, after a pause; others not", async () => {
    vi.useFakeTimers();
    const s = new FakeStorage();
    const srv = fakeServer({});
    link = await loadPrefs({ prefixes: ["pc-view."], storage: s as unknown as Storage, fetch: srv.fetch, delayMs: 100 });
    s.setItem("pc-view.theme", '"dark"');
    s.setItem("pc-view.lang", '"en"');
    s.setItem("foreign", "1");
    s.removeItem("pc-view.lang");
    expect(srv.puts).toEqual([]);
    vi.advanceTimersByTime(150);
    expect(srv.puts).toEqual([{ "pc-view.theme": '"dark"', "pc-view.lang": null }]);
    // the page leaving: what waits is sent at once
    s.setItem("pc-view.panel", '"help"');
    link.flush();
    expect(srv.puts.at(-1)).toEqual({ "pc-view.panel": '"help"' });
    const [, init] = srv.calls.mock.calls.at(-1)!;
    expect(init?.keepalive).toBe(true);
  });

  it("clear() removes the program's keys on the server too", async () => {
    vi.useFakeTimers();
    const s = new FakeStorage();
    const srv = fakeServer({ "a.x": "1" });
    link = await loadPrefs({ prefixes: ["a."], storage: s as unknown as Storage, fetch: srv.fetch, delayMs: 10 });
    s.clear();
    vi.advanceTimersByTime(20);
    expect(srv.puts).toEqual([{ "a.x": null }]);
  });

  it("no server: the browser's copy as before, the page drawn all the same", async () => {
    const s = new FakeStorage();
    s.setItem("a.theme", '"light"');
    link = await loadPrefs({ prefixes: ["a."], storage: s as unknown as Storage, fetch: fakeServer(null, false).fetch });
    expect(link.synced).toBe(false);
    expect(s.getItem("a.theme")).toBe('"light"');
  });

  it("the headers of the page (a key) on every request", async () => {
    const srv = fakeServer({});
    const s = new FakeStorage();
    link = await loadPrefs({ prefixes: ["a."], storage: s as unknown as Storage, fetch: srv.fetch, headers: { "X-Key": "k" }, delayMs: 0 });
    expect((srv.calls.mock.calls[0][1]?.headers as Record<string, string>)["X-Key"]).toBe("k");
  });

  it("uninstall gives the storage its own methods back", async () => {
    const s = new FakeStorage();
    const before = FakeStorage.prototype.setItem;
    link = await loadPrefs({ prefixes: ["a."], storage: s as unknown as Storage, fetch: fakeServer({}).fetch });
    expect(FakeStorage.prototype.setItem).not.toBe(before);
    link.uninstall();
    expect(FakeStorage.prototype.setItem).toBe(before);
    expect(ownEntries(s as unknown as Storage, ["a."])).toEqual({});
  });
});
