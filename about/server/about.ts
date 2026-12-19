// View-Shell/about/server/about.ts: in every program as the submodule src/view-shell
// (about/README.md); not changed in a program.
//
// What Help › About shows (shell/About.tsx), from one request, GET /api/about: the name, the
// version, the description in both languages (the program's docs/about.json), the changes of this version (from git at build time:
// tools/about.mjs writes them with docs/about.json into dist/about.json, a package has no git),
// and the latest release on GitHub with what changed in it (the "Zmiany / Changes" list of its
// notes, written by tools/mk_release.sh). GitHub is asked the way upgrade/ asks it, never
// otherwise: `latest` is what registerUpgrade returns; a program without upgrade/ gives its
// `cache` and the same latestRelease answers from the same file. GET /api/about/license: the
// license as text: dist/LICENSE.txt (View-Shell's LICENSE.txt, the family's freeware license,
// copied by tools/about.mjs; the program's own LICENSE when its docs/about.json names its own
// license, "license": "GPL-3.0-only"), else the LICENSE of the checkout. Its two sentences are
// the window's own (shell/About.tsx): the freeware ones for every program, the GPL's for CAD View. GET /api/about?github=0:
// at once, without GitHub (the page shows the rest while it waits).
//
//   const upgrade = registerUpgrade(app, { id, repo, version, root, cache, stop });
//   registerAbout(app, { version, root, latest: upgrade.latest });

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { latestRelease, newer, type LatestRelease } from "../../upgrade/server/upgrade.js";

export type { LatestRelease };

export interface AboutText {
  /** what the program is, one or two sentences */
  description?: string;
}

/** docs/about.json of the program (and dist/about.json, with `changes`) */
export interface AboutMeta {
  /** FITS View */
  name: string;
  /** its repository: FITS-View (the releases: FITS-View-release) */
  repo?: string;
  /** the program's own license (SPDX: "GPL-3.0-only"), its text the program's LICENSE; absent: the family's freeware */
  license?: string;
  pl?: AboutText;
  en?: AboutText;
  /** written at build time: the changes, and the version from git (as the packages have it) */
  changes?: Changes;
  version?: string;
}

export interface Changes {
  /** the tag the changes are counted from (null: the whole history) */
  since: string | null;
  /** the tag they end at (null: what was built is past the last tag) */
  to: string | null;
  items: string[];
  /** the same changes in Polish (docs/changes-pl.json of the program, tools/about.mjs), when it names any */
  pl?: string[];
}

/** what the page is told */
export interface AboutState {
  name: string;
  version: string;
  repo?: string;
  /** the text of the license can be fetched: /api/about/license */
  licenseFile: boolean;
  /** the program's own license (docs/about.json), absent for the family's freeware */
  license?: string;
  pl: AboutText;
  en: AboutText;
  changes: Changes;
  /** the latest release on GitHub, when known */
  latest?: { tag: string; version: string; url: string; newer: boolean; installable: boolean; changes: string[] };
}

export interface AboutOptions {
  /** the version of this one (as upgrade/ is given it), when the build wrote none (dist/about.json) */
  version: string;
  /** the folder of package.json (packageRoot(here)): dist/about.json, docs/about.json */
  root: string;
  /** the latest release: registerUpgrade's `latest`, or the program's own (Start View) */
  /** force: Check for updates, GitHub asked at once */
  latest?: (force?: boolean) => Promise<LatestRelease | undefined>;
  /** without `latest`: the cache folder, GitHub asked as upgrade/ asks (its upgrade-release.json) */
  cache?: string;
  /** the name shown, when one build serves two programs (Start View and SELstart); default docs/about.json's */
  name?: string;
  /** dist/about.json elsewhere */
  file?: string;
  /** how long the page waits for GitHub, ms (then it is shown without it) */
  wait?: number;
}

/** the list under "## Zmiany / Changes" (or "## Changes", "## Zmiany") of release notes */
export function changesInNotes(notes: string): string[] {
  const out: string[] = [];
  let inside = false;
  for (const line of notes.replace(/\r/g, "").split("\n")) {
    if (/^#{1,3}\s/.test(line)) {
      if (inside) break;
      inside = /^#{1,3}\s+(zmiany|changes)\b/i.test(line);
      continue;
    }
    const m = inside ? /^\s*[-*]\s+(?:[0-9a-f]{7,40}\s+)?(.+?)\s*$/.exec(line) : null;
    if (m?.[1]) out.push(m[1]);
  }
  return out;
}

/** dist/about.json (built), else docs/about.json of the checkout (no changes: not built yet) */
export function readAbout(root: string, file?: string): AboutMeta {
  for (const f of [file ?? path.join(root, "dist", "about.json"), path.join(root, "docs", "about.json")]) {
    try {
      const j = JSON.parse(readFileSync(f, "utf8")) as AboutMeta;
      if (j && typeof j.name === "string") return j;
    } catch {
      // the next
    }
  }
  const pkg = (() => {
    try {
      return JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as { name?: string };
    } catch {
      return {};
    }
  })();
  return { name: pkg.name ?? "?" };
}

/**
 * the text of the license: the build's copy (dist/LICENSE.txt), else the checkout's LICENSE; with
 * a license of its own (docs/about.json "license") the program's LICENSE first, so a stale
 * freeware copy of an older build is never served for it
 */
const licenseFile = (root: string, file?: string, own?: boolean) => {
  const built = path.join(path.dirname(file ?? path.join(root, "dist", "about.json")), "LICENSE.txt");
  const checkout = path.join(root, "LICENSE");
  return (own ? [checkout, built] : [built, checkout]).find((f) => existsSync(f));
};

export function registerAbout(app: FastifyInstance, o: AboutOptions): void {
  const meta = readAbout(o.root, o.file);
  const own = !!meta.license && !/^freeware$/i.test(meta.license);
  // the build's (git describe, as the packages are named); a checkout's package.json says 0.1.0
  const version = meta.version ?? o.version;
  const latest =
    o.latest ??
    (o.cache && meta.repo
      ? async (force = false) => {
          const r = await latestRelease(meta.repo!, path.join(o.cache!, "upgrade-release.json"), fetch, undefined, force);
          return r ? { tag: r.tag, version: r.tag.replace(/^v/, ""), url: r.url, notes: r.notes } : undefined;
        }
      : undefined);

  // ?github=0: at once, without the latest release (the page asks again for it); ?check=1: Check
  // for updates, GitHub asked at once
  app.get<{ Querystring: { github?: string; check?: string } }>("/api/about", async (req): Promise<AboutState> => {
    let rel: LatestRelease | undefined;
    if (latest && req.query?.github !== "0") {
      let timer: NodeJS.Timeout | undefined;
      rel = await Promise.race([
        latest(req.query?.check === "1").catch(() => undefined),
        new Promise<undefined>((resolve) => (timer = setTimeout(() => resolve(undefined), o.wait ?? 5000))),
      ]);
      clearTimeout(timer);
    }
    const lic = licenseFile(o.root, o.file, own);
    return {
      name: o.name ?? meta.name,
      version,
      repo: meta.repo,
      licenseFile: !!lic,
      ...(own ? { license: meta.license } : {}),
      pl: meta.pl ?? {},
      en: meta.en ?? {},
      changes: meta.changes ?? { since: null, to: null, items: [] },
      latest: rel
        ? {
            tag: rel.tag,
            version: rel.version,
            url: rel.url,
            newer: newer(rel.version, version),
            installable: !!rel.installable,
            changes: changesInNotes(rel.notes ?? ""),
          }
        : undefined,
    };
  });

  app.get("/api/about/license", async (_req, reply) => {
    const lic = licenseFile(o.root, o.file, own);
    if (!lic) return reply.code(404).send({ error: "no license file" });
    return reply.type("text/plain; charset=utf-8").send(readFileSync(lic, "utf8"));
  });
}
