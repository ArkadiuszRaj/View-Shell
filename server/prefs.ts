// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The page's choices (theme, language, panels…) kept by the server, in a file of the program's
// own folder. The page lives at http://127.0.0.1:<port>, and most programs take another port at
// every start: the browser's storage (localStorage) is per address, so a choice kept only there
// is lost at the next start. upgrade/server/upgrade.ts keeps its own choices in <cache>/upgrade.json
// for the same reason. The page's side is shell/prefs.ts (loadPrefs): it fills localStorage from
// here before the page draws and writes every change back. Shared by every View program
// (View-Shell server/).
//
//   registerPrefs(app, { file: path.join(cacheHome(), "prefs.json") })
//
// GET /api/prefs  → { prefs: { key: "value", … }, fresh }   fresh: no file yet (the page then
//                   sends what its localStorage had: the choices of the time before)
// PUT /api/prefs  ← { key: "value" | null, … }  merged; null removes the key → { prefs }
// The keys and the values are strings (what localStorage holds); a key up to MAX_KEY characters,
// the whole file up to maxBytes (413 beyond it, nothing written). The file is written whole into
// a .tmp beside it, then renamed over it (no half-written file after a crash). The routes are
// under /api: the program's guard (siteGuard, a key) applies to them as to the rest.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";

export type Prefs = Record<string, string>;

export interface PrefsOptions {
  /** the JSON file, e.g. <cache>/prefs.json */
  file: string;
  /** the most the file may hold, in bytes (256 KiB by default) */
  maxBytes?: number;
  /** the route, "/api/prefs" by default */
  route?: string;
}

/** the longest key */
export const MAX_KEY = 200;
export const MAX_BYTES = 256 * 1024;

/** the file read: its object of strings, or null when there is none or it cannot be read */
export function readPrefs(file: string): Prefs | null {
  let raw: string;
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  try {
    const o = JSON.parse(raw) as unknown;
    if (!o || typeof o !== "object" || Array.isArray(o)) return null;
    const out: Prefs = {};
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) if (typeof v === "string") out[k] = v;
    return out;
  } catch {
    return null;
  }
}

/** the file written whole: a .tmp beside it, renamed over it */
export function writePrefs(file: string, prefs: Prefs): void {
  mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(prefs, null, 1));
  renameSync(tmp, file);
}

/** a change asked by the page applied to what is kept: the new object, or why it is refused */
export function mergePrefs(kept: Prefs, change: unknown, maxBytes = MAX_BYTES): { prefs: Prefs } | { error: string; code: number } {
  if (!change || typeof change !== "object" || Array.isArray(change)) return { error: "an object of strings expected", code: 400 };
  const next: Prefs = { ...kept };
  for (const [k, v] of Object.entries(change as Record<string, unknown>)) {
    if (!k || k.length > MAX_KEY) return { error: `a key of 1 to ${MAX_KEY} characters expected`, code: 400 };
    if (v === null) delete next[k];
    else if (typeof v === "string") next[k] = v;
    else return { error: `the value of ${k} is not a string`, code: 400 };
  }
  if (Buffer.byteLength(JSON.stringify(next, null, 1)) > maxBytes) return { error: `more than ${maxBytes} bytes of choices`, code: 413 };
  return { prefs: next };
}

/**
 * the body as an object: parsed already by fastify, or a Buffer or a string where the program
 * took fastify's parsers away (SELect: every body a Buffer); undefined when it is no JSON
 */
export function bodyOf(body: unknown): unknown {
  if (Buffer.isBuffer(body)) body = body.toString("utf8");
  if (typeof body !== "string") return body;
  try {
    return JSON.parse(body) as unknown;
  } catch {
    return undefined;
  }
}

export function registerPrefs(app: FastifyInstance, o: PrefsOptions): void {
  const route = o.route ?? "/api/prefs";
  const maxBytes = o.maxBytes ?? MAX_BYTES;
  // read once; afterwards what was written (one server writes the file)
  let kept: Prefs | null | undefined;
  const now = (): Prefs | null => (kept === undefined ? (kept = readPrefs(o.file)) : kept);

  app.get(route, async (_req, reply) => {
    reply.header("Cache-Control", "no-store");
    const p = now();
    return { prefs: p ?? {}, fresh: p === null };
  });
  app.put(route, { bodyLimit: maxBytes * 2 }, async (req, reply) => {
    const r = mergePrefs(now() ?? {}, bodyOf(req.body), maxBytes);
    if ("error" in r) return reply.code(r.code).send({ error: r.error });
    try {
      writePrefs(o.file, r.prefs);
    } catch (e) {
      return reply.code(500).send({ error: `not written: ${(e as Error).message}` });
    }
    kept = r.prefs;
    reply.header("Cache-Control", "no-store");
    return { prefs: r.prefs };
  });
}
