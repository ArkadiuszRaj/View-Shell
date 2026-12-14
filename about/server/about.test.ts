// about/server/about.ts: GET /api/about and /api/about/license, the changes of a release's notes
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import Fastify from "fastify";
import { describe, expect, test } from "vitest";
import { changesInNotes, readAbout, registerAbout, type AboutState } from "./about.js";

const NOTES = `# App v1.7

## Artefacts

| file | size (bytes) | sha-256 |
|------|-------------:|---------|
| \`app-1.7-x86_64.AppImage\` | 1 | \`${"a".repeat(64)}\` |

## Zmiany / Changes

Since \`v1.6\`:

- Circles drawn as arcs
- 1a2b3c4 The window on shell 2.2

## Manual
- \`App-manual.pdf\`
`;

function app(meta: object | null, license = true) {
  const root = mkdtempSync(path.join(os.tmpdir(), "about-"));
  writeFileSync(path.join(root, "package.json"), JSON.stringify({ name: "demo-app" }));
  if (meta) {
    mkdirSync(path.join(root, "dist"));
    writeFileSync(path.join(root, "dist", "about.json"), JSON.stringify(meta));
  }
  if (license) writeFileSync(path.join(root, "LICENSE"), "View programs — freeware license\n");
  return root;
}

const META = {
  name: "Demo View",
  repo: "Demo-View",
  pl: { description: "Przeglądarka." },
  en: { description: "A viewer." },
  changes: { since: "v1.5", to: "v1.6", items: ["One", "Two"] },
};

describe("Help › About, the server", () => {
  test("the list of changes of a release's notes", () => {
    expect(changesInNotes(NOTES)).toEqual(["Circles drawn as arcs", "The window on shell 2.2"]);
    expect(changesInNotes("## Changes\n\n- a\n- b")).toEqual(["a", "b"]);
    expect(changesInNotes("# x\n\n## Artefacts\n- not a change")).toEqual([]);
  });

  test("the program, its changes, a newer release with its own", async () => {
    const f = Fastify();
    registerAbout(f, { version: "1.6", root: app(META), latest: async () => ({ tag: "v1.7", version: "1.7", url: "https://example.org/r", notes: NOTES, installable: true }) });
    const s = (await f.inject("/api/about")).json() as AboutState;
    expect(s.name).toBe("Demo View");
    expect(s.version).toBe("1.6");
    expect(s.licenseFile).toBe(true);
    expect(s.pl.description).toBe("Przeglądarka.");
    expect(s.changes.items).toEqual(["One", "Two"]);
    expect(s.latest).toEqual({ tag: "v1.7", version: "1.7", url: "https://example.org/r", newer: true, installable: true, changes: ["Circles drawn as arcs", "The window on shell 2.2"] });
    const lic = await f.inject("/api/about/license");
    expect(lic.headers["content-type"]).toMatch(/^text\/plain/);
    expect(lic.body).toMatch(/^View programs — freeware license/);
  });

  test("?github=0 does not wait for GitHub; an answer too late is not waited for", async () => {
    const f = Fastify();
    let asked = 0;
    registerAbout(f, { version: "1.6", root: app(META), wait: 50, latest: () => (asked++, new Promise(() => {})) });
    expect(((await f.inject("/api/about?github=0")).json() as AboutState).latest).toBeUndefined();
    expect(asked).toBe(0);
    expect(((await f.inject("/api/about")).json() as AboutState).latest).toBeUndefined();
    expect(asked).toBe(1);
  });

  test("?check=1 (Check for updates) asks GitHub at once: latest(true)", async () => {
    const f = Fastify();
    const forced: boolean[] = [];
    registerAbout(f, { version: "1.6", root: app(META), latest: async (force) => (forced.push(!!force), { tag: "v1.7", version: "1.7", url: "" }) });
    await f.inject("/api/about");
    await f.inject("/api/about?check=1");
    expect(forced).toEqual([false, true]);
  });

  test("no license file: no text to open; not built: docs/about.json, no changes", async () => {
    const root = app(null, false);
    mkdirSync(path.join(root, "docs"));
    writeFileSync(path.join(root, "docs", "about.json"), JSON.stringify({ name: "Bare", en: { description: "Bare." } }));
    expect(readAbout(root).name).toBe("Bare");
    const f = Fastify();
    registerAbout(f, { version: "0.1", root, latest: async () => undefined });
    const s = (await f.inject("/api/about")).json() as AboutState;
    expect(s).toMatchObject({ name: "Bare", licenseFile: false, changes: { items: [] } });
    expect((await f.inject("/api/about/license")).statusCode).toBe(404);
  });

  test("the version of the build before the one given (a checkout's package.json)", async () => {
    const f = Fastify();
    registerAbout(f, { version: "0.1.0", root: app({ ...META, version: "1.6+4.gabc1234" }), latest: async () => ({ tag: "v1.6", version: "1.6", url: "" }) });
    const s = (await f.inject("/api/about")).json() as AboutState;
    expect(s.version).toBe("1.6+4.gabc1234");
    expect(s.latest?.newer).toBe(false);
  });

  test("a license of its own: said, and the program's LICENSE served before a stale freeware copy", async () => {
    const root = app({ ...META, license: "GPL-3.0-only" }, false);
    writeFileSync(path.join(root, "LICENSE"), "GNU GENERAL PUBLIC LICENSE\n");
    writeFileSync(path.join(root, "dist", "LICENSE.txt"), "View programs — freeware license\n");
    const f = Fastify();
    registerAbout(f, { version: "1.6", root, latest: async () => undefined });
    const s = (await f.inject("/api/about")).json() as AboutState;
    expect(s.license).toBe("GPL-3.0-only");
    expect(s.licenseFile).toBe(true);
    expect((await f.inject("/api/about/license")).body).toMatch(/^GNU GENERAL PUBLIC LICENSE/);
    // the family's freeware: no license said, the build's copy served
    const g = Fastify();
    const free = app(META);
    writeFileSync(path.join(free, "dist", "LICENSE.txt"), "built copy\n");
    registerAbout(g, { version: "1.6", root: free, latest: async () => undefined });
    expect(((await g.inject("/api/about")).json() as AboutState).license).toBeUndefined();
    expect((await g.inject("/api/about/license")).body).toBe("built copy\n");
  });

  test("nothing at all: the name of package.json", () => {
    expect(readAbout(app(null)).name).toBe("demo-app");
  });
});
