// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// server/prefs.ts: the page's choices in a file of the program, across its starts
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Fastify from "fastify";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MAX_KEY, mergePrefs, readPrefs, registerPrefs } from "./prefs.js";

let dir: string;
beforeEach(() => void (dir = mkdtempSync(path.join(tmpdir(), "prefs-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const server = (file: string, maxBytes?: number) => {
  const app = Fastify();
  registerPrefs(app, { file, maxBytes });
  return app;
};

describe("mergePrefs", () => {
  it("sets, replaces and removes (null)", () => {
    const r = mergePrefs({ "a.theme": "\"dark\"", "a.lang": "\"pl\"" }, { "a.theme": "\"light\"", "a.lang": null, "a.panel": "null" });
    expect(r).toEqual({ prefs: { "a.theme": "\"light\"", "a.panel": "null" } });
  });
  it("refuses what is not an object of strings", () => {
    expect(mergePrefs({}, [1])).toMatchObject({ code: 400 });
    expect(mergePrefs({}, "x")).toMatchObject({ code: 400 });
    expect(mergePrefs({}, { a: 1 })).toMatchObject({ code: 400 });
    expect(mergePrefs({}, { ["k".repeat(MAX_KEY + 1)]: "v" })).toMatchObject({ code: 400 });
  });
  it("refuses more than the limit (413)", () => {
    expect(mergePrefs({}, { a: "x".repeat(2000) }, 1000)).toMatchObject({ code: 413 });
  });
});

describe("readPrefs", () => {
  it("none, broken, not an object: null; only strings kept", () => {
    const f = path.join(dir, "p.json");
    expect(readPrefs(f)).toBeNull();
    writeFileSync(f, "{broken");
    expect(readPrefs(f)).toBeNull();
    writeFileSync(f, "[1]");
    expect(readPrefs(f)).toBeNull();
    writeFileSync(f, JSON.stringify({ a: "1", b: 2 }));
    expect(readPrefs(f)).toEqual({ a: "1" });
  });
});

describe("/api/prefs", () => {
  it("fresh at first, then what was put, kept across a new server on the same file", async () => {
    const file = path.join(dir, "sub", "prefs.json");
    const a = server(file);
    expect((await a.inject({ url: "/api/prefs" })).json()).toEqual({ prefs: {}, fresh: true });
    const put = await a.inject({ method: "PUT", url: "/api/prefs", payload: { "x.theme": "\"light\"", "x.lang": "\"pl\"" } });
    expect(put.statusCode).toBe(200);
    expect(put.json()).toEqual({ prefs: { "x.theme": "\"light\"", "x.lang": "\"pl\"" } });
    await a.inject({ method: "PUT", url: "/api/prefs", payload: { "x.lang": null } });
    await a.close();
    // the next start: another port, the same file
    const b = server(file);
    const got = await b.inject({ url: "/api/prefs" });
    expect(got.headers["cache-control"]).toBe("no-store");
    expect(got.json()).toEqual({ prefs: { "x.theme": "\"light\"" }, fresh: false });
    await b.close();
    // written whole, no .tmp left
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ "x.theme": "\"light\"" });
    expect(readdirSync(path.dirname(file))).toEqual(["prefs.json"]);
  });
  it("a refused change writes nothing", async () => {
    const file = path.join(dir, "prefs.json");
    const a = server(file, 1000);
    expect((await a.inject({ method: "PUT", url: "/api/prefs", payload: { a: 5 } })).statusCode).toBe(400);
    expect((await a.inject({ method: "PUT", url: "/api/prefs", payload: { a: "x".repeat(1500) } })).statusCode).toBe(413);
    expect(existsSync(file)).toBe(false);
    await a.close();
  });
  it("a program without fastify's parsers (every body a Buffer, as SELect's): the JSON read all the same", async () => {
    const file = path.join(dir, "prefs.json");
    const app = Fastify();
    app.removeAllContentTypeParsers();
    app.addContentTypeParser("*", { parseAs: "buffer" }, (_req, body, done) => done(null, body));
    registerPrefs(app, { file });
    const put = await app.inject({ method: "PUT", url: "/api/prefs", headers: { "content-type": "application/json" }, payload: JSON.stringify({ "s.theme": "dark" }) });
    expect(put.statusCode).toBe(200);
    expect(readPrefs(file)).toEqual({ "s.theme": "dark" });
    expect((await app.inject({ method: "PUT", url: "/api/prefs", headers: { "content-type": "application/json" }, payload: "{no" })).statusCode).toBe(400);
    await app.close();
  });
  it("behind the program's guard: a hook of onRequest refuses it as the rest of /api", async () => {
    const app = Fastify();
    app.addHook("onRequest", async (req, reply) => {
      if (req.headers["x-key"] !== "k") return reply.code(403).send({ error: "no key" });
    });
    registerPrefs(app, { file: path.join(dir, "p.json") });
    expect((await app.inject({ url: "/api/prefs" })).statusCode).toBe(403);
    expect((await app.inject({ url: "/api/prefs", headers: { "x-key": "k" } })).statusCode).toBe(200);
    await app.close();
  });
});
