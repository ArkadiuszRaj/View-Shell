import Fastify from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerSiteGuard } from "./siteGuard.js";

describe("the API only to the application's own page", () => {
  const app = Fastify();
  beforeAll(async () => {
    registerSiteGuard(app, { host: "127.0.0.1" });
    app.get("/api/state", async () => ({ secret: true }));
    app.post("/api/upgrade/start", async () => ({ started: true }));
    app.get("/index.html", async () => "page");
    await app.ready();
  });
  afterAll(() => app.close());
  const req = (method: "GET" | "POST", url: string, headers: Record<string, string>) => app.inject({ method, url, headers: { host: "127.0.0.1:4310", ...headers } });

  it("lets the page itself in", async () => {
    expect((await req("GET", "/api/state", { "sec-fetch-site": "same-origin" })).statusCode).toBe(200);
    expect((await req("POST", "/api/upgrade/start", { origin: "http://127.0.0.1:4310", "sec-fetch-site": "same-origin" })).statusCode).toBe(200);
    expect((await req("GET", "/api/state", {})).statusCode).toBe(200); // curl, a script of this computer
    expect((await req("GET", "/api/state", { "sec-fetch-site": "none" })).statusCode).toBe(200); // an address typed
  });

  it("refuses another site's page, by any route", async () => {
    expect((await req("POST", "/api/upgrade/start", { origin: "https://evil.example", "sec-fetch-site": "cross-site" })).statusCode).toBe(403);
    expect((await req("GET", "/api/state", { "sec-fetch-site": "cross-site" })).statusCode).toBe(403); // <img src>
    expect((await req("GET", "/api/state", { "sec-fetch-site": "same-site" })).statusCode).toBe(403); // another port of 127.0.0.1
    expect((await req("POST", "/api/upgrade/start", { origin: "http://127.0.0.1:9999" })).statusCode).toBe(403);
    expect((await req("POST", "/api/upgrade/start", { origin: "null" })).statusCode).toBe(403);
    expect((await req("GET", "/%61pi/state", { "sec-fetch-site": "cross-site" })).statusCode).toBe(403);
  });

  it("refuses a name of another site (DNS rebinding)", async () => {
    const r = await app.inject({ method: "GET", url: "/api/state", headers: { host: "evil.example:4310", origin: "http://evil.example:4310", "sec-fetch-site": "same-origin" } });
    expect(r.statusCode).toBe(403);
  });

  it("leaves the files of the page alone", async () => {
    expect((await req("GET", "/index.html", { "sec-fetch-site": "cross-site" })).statusCode).toBe(200);
  });
});

describe("the passive loads a sandboxed page of the application may make", () => {
  const app = Fastify();
  beforeAll(async () => {
    registerSiteGuard(app, { host: "127.0.0.1", passive: (url: string) => url.startsWith("/api/page/") });
    app.get("/api/page/*", async () => "picture");
    app.get("/api/state", async () => ({ secret: true }));
    await app.ready();
  });
  afterAll(() => app.close());
  const get = (url: string, headers: Record<string, string>) => app.inject({ method: "GET", url, headers: { host: "127.0.0.1:4310", ...headers } });
  it("a picture of a page: yes; anything else of another site: no", async () => {
    expect((await get("/api/page/r/a.png", { "sec-fetch-site": "cross-site", "sec-fetch-dest": "image" })).statusCode).toBe(200);
    expect((await get("/api/page/r/a.html", { "sec-fetch-site": "cross-site", "sec-fetch-dest": "document" })).statusCode).toBe(403);
    expect((await get("/api/page/r/a.js", { "sec-fetch-site": "cross-site", "sec-fetch-dest": "script" })).statusCode).toBe(403);
    expect((await get("/api/page/r/a.json", { "sec-fetch-site": "cross-site", "sec-fetch-dest": "empty" })).statusCode).toBe(403);
    expect((await get("/api/state", { "sec-fetch-site": "cross-site", "sec-fetch-dest": "image" })).statusCode).toBe(403);
  });
});

describe("SELect's wildcard route: the API told by its path", () => {
  const app = Fastify();
  beforeAll(async () => {
    registerSiteGuard(app, { host: "127.0.0.1" });
    app.get("/*", async () => ({ any: true }));
    await app.ready();
  });
  afterAll(() => app.close());
  const get = (url: string, headers: Record<string, string>) => app.inject({ method: "GET", url, headers: { host: "127.0.0.1:8765", ...headers } });

  it("guards /api/… behind /*, leaves the page's files alone", async () => {
    expect((await get("/api/state", { "sec-fetch-site": "cross-site" })).statusCode).toBe(403);
    expect((await get("/%61pi/state", { "sec-fetch-site": "cross-site" })).statusCode).toBe(403);
    expect((await get("/api/state", { "sec-fetch-site": "same-origin" })).statusCode).toBe(200);
    expect((await get("/assets/index.js", { "sec-fetch-site": "cross-site" })).statusCode).toBe(200);
  });
});
