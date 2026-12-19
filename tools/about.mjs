#!/usr/bin/env node
// View-Shell/tools/about.mjs: what Help › About shows that is written at build time (README:
// "Help › About"). In every program as src/view-shell/tools/about.mjs; not changed there.
//
//   node src/view-shell/tools/about.mjs [ROOT] [--out DIR]   ROOT/docs/about.json with the
//        changes of this version into DIR/about.json (default ROOT/dist), the family's license
//        (View-Shell LICENSE.txt) beside it as DIR/LICENSE.txt (the program's own LICENSE when
//        docs/about.json names a license of its own: "license": "GPL-3.0-only"), and the version from git as the
//        packages have it (a checkout's package.json says 0.1.0): a package has no git, so
//        `npm run build` writes them
//   node src/view-shell/tools/about.mjs [ROOT] --md [--tag TAG]   the same changes as a Markdown
//        list ("- …" lines), for the notes of a release (tools/mk_release.sh)
//
// The changes: the subjects of the commits from the previous tag. At a tag v1.7 (a release:
// mk_release.sh tags before it builds) those of v1.6..v1.7; elsewhere those since the last tag
// (a build between releases). Each shortened to its first clause (about 100 characters at most),
// without merges and trivial commits (a bump, a typo, screenshots, CI only), without the commits
// that only move the submodule (a subject "View-Shell moved to …", "src/view-shell moved …", or
// src/view-shell the only file touched) and without any e-mail address. Without git or tags: what git can say, never an error.
//
// The program's words for its changes (A-4 of Mosaic View's manual tests 2026-12-19: on the Polish
// page the list was English, with a change only the one who builds cares about): the optional
// docs/changes-pl.json, {"the start of a change": "its Polish words", "the start of another": ""};
// the longest start a change begins with gives its Polish words (about.json changes.pl, beside
// items), "" leaves the change out of every list (the build, the tests), a change not named is
// listed as it is.

import { execFileSync } from "node:child_process";
import { copyFileSync, realpathSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** the longest change kept whole */
export const MAX = 100;
/** the most changes listed */
export const MAX_ITEMS = 40;

const EMAIL = /<?[\w.+-]+@[\w-]+(\.[\w-]+)+>?/g;
/** a commit not worth listing: a merge, a bump, a typo, screenshots, CI only, work in progress */
const TRIVIAL = /^(merge\b|bump\b|typos?\b|fix(es)? typos?\b|literówk|screenshots?\b|zrzuty\b|ci\b|ci:|\[ci\]|wip\b|release v?\d|v?\d+(\.\d+)+$)/i;

/** a commit that only moves the submodule of View-Shell: internal, not a change of the program */
const SUBMODULE = /^(view-shell moved to\b|src\/view-shell moved\b)/i;

/** a subject not worth listing (a submodule move too) */
export function trivial(subject) {
  const s = subject.trim();
  return TRIVIAL.test(s) || SUBMODULE.test(s);
}

/** the files of a commit are only the submodule src/view-shell */
export function onlySubmodule(files) {
  const f = files.filter((x) => x.trim());
  return f.length > 0 && f.every((x) => x.trim() === "src/view-shell");
}

/** no e-mail address in what is shown or published */
export function noEmail(s) {
  return s.replace(EMAIL, "").replace(/\s{2,}/g, " ").replace(/\s+([,;:)])/g, "$1").trim();
}

/**
 * a subject as one short change: its first clause (up to the first ";"), and when that is still
 * longer than `max`, cut at a ":", " — " or " (" past its first 30 characters, else at the last
 * ", " before `max`, else at a word with "…"
 */
export function shorten(subject, max = MAX) {
  let s = noEmail(subject.split("\n")[0] ?? "").trim();
  s = (s.split(/;\s/)[0] ?? s).trim();
  if (s.length > max) {
    const head = s.slice(0, max + 1);
    const strong = [": ", " — ", " – ", " ("].map((b) => head.indexOf(b, 30)).filter((i) => i > 0 && i <= max);
    if (strong.length) s = s.slice(0, Math.min(...strong));
    else {
      const comma = head.lastIndexOf(", ");
      if (comma >= 30) s = s.slice(0, comma);
      else {
        const space = s.lastIndexOf(" ", max - 1);
        s = s.slice(0, space > 30 ? space : max - 1) + "…";
      }
    }
  }
  s = s.replace(/[\s,:;(—–-]+$/, "");
  // an unclosed bracket left by the cut
  if ((s.match(/\(/g) ?? []).length > (s.match(/\)/g) ?? []).length) s = s.replace(/\s*\([^)]*$/, "");
  return s;
}

/** the subjects as the list of changes: shortened, the trivial and the repeated left out */
export function changeList(subjects, max = MAX_ITEMS) {
  const seen = new Set();
  const out = [];
  for (const subject of subjects) {
    if (!subject.trim() || trivial(subject)) continue;
    const s = shorten(subject);
    if (!s || seen.has(s.toLowerCase())) continue;
    seen.add(s.toLowerCase());
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

/** docs/changes-pl.json of the program: the starts of changes and their Polish words ({} without it) */
export function readChangeWords(root) {
  try {
    const words = JSON.parse(readFileSync(path.join(root, "docs", "changes-pl.json"), "utf8"));
    return words && typeof words === "object" && !Array.isArray(words) ? words : {};
  } catch {
    return {};
  }
}

/** the Polish words of a change: of the longest start it begins with; undefined when none is named */
export function wordsFor(item, words) {
  let best;
  for (const [start, text] of Object.entries(words)) {
    if (typeof text === "string" && start && item.startsWith(start) && (best === undefined || start.length > best.length)) best = start;
  }
  return best === undefined ? undefined : words[best];
}

/** the changes with the program's words: those it leaves out ("") gone, `pl` beside `items` when any is named */
export function withWords(items, words) {
  const kept = items.filter((i) => wordsFor(i, words) !== "");
  const pl = kept.map((i) => wordsFor(i, words));
  return { items: kept, ...(pl.some((w) => w !== undefined) ? { pl: pl.map((w, i) => w ?? kept[i]) } : {}) };
}

const git = (root, ...args) => {
  try {
    return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch {
    return undefined;
  }
};

/**
 * the changes of this version from git: `tag` (default: the tag at HEAD, if any) and the tag
 * before it; without a tag at HEAD, the last tag and HEAD
 */
export function gitChanges(root, tag) {
  const match = ["--tags", "--abbrev=0", "--match", "v[0-9]*"];
  const at = tag ?? git(root, "describe", "--tags", "--exact-match", "--match", "v[0-9]*", "HEAD");
  const to = at || undefined;
  const since = to ? git(root, "describe", ...match, `${to}^`) : git(root, "describe", ...match, "HEAD");
  const end = to ?? "HEAD";
  // each commit with the files it touched: one that only moved src/view-shell is left out
  const log = git(root, "log", "--no-merges", "--name-only", "--format=%x1e%s", since ? `${since}..${end}` : end, "-n", "200");
  const subjects = (log ?? "")
    .split("\x1e")
    .filter((c) => c.trim())
    .map((c) => {
      const [subject = "", ...files] = c.split("\n");
      return onlySubmodule(files) ? "" : subject;
    });
  return { since: since || null, to: to ?? null, ...withWords(changeList(subjects), readChangeWords(root)) };
}

/**
 * the version as the packages have it (packaging/package.sh): 1.7 at the tag v1.7, 1.7+3.gabc1234
 * three commits after it, .dirty with uncommitted changes; undefined without a tag
 */
export function gitVersion(root) {
  let d = git(root, "describe", "--tags", "--match", "v[0-9]*", "--dirty", "--abbrev=7");
  if (!d) return undefined;
  d = d.replace(/^v/, "");
  const dirty = d.endsWith("-dirty");
  if (dirty) d = d.slice(0, -"-dirty".length);
  const m = /^(.*)-([0-9]+)-g([0-9a-f]+)$/.exec(d);
  const v = m ? `${m[1]}+${m[2]}.g${m[3]}${dirty ? ".dirty" : ""}` : `${d}${dirty ? "+dirty" : ""}`;
  return v.replace(/-/g, "~");
}

/** the program has a license of its own (docs/about.json "license", not "freeware") */
export function ownLicense(about) {
  const id = typeof about?.license === "string" ? about.license.trim() : "";
  return id && !/^freeware$/i.test(id) ? id : undefined;
}

/**
 * the file that becomes dist/LICENSE.txt: the program's own LICENSE when it has its own license
 * (never the freeware text in its place: none when it lacks one), else View-Shell's LICENSE.txt
 * (the program's LICENSE when that is missing)
 */
export function licenseSource(root, about) {
  const mine = path.join(root, "LICENSE");
  if (ownLicense(about)) return existsSync(mine) ? mine : undefined;
  return [path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "LICENSE.txt"), mine].find((f) => existsSync(f));
}

function main(argv) {
  const args = [...argv];
  const opt = (name) => {
    const i = args.indexOf(name);
    if (i < 0) return undefined;
    const v = args[i + 1];
    args.splice(i, 2);
    return v;
  };
  const md = args.includes("--md");
  if (md) args.splice(args.indexOf("--md"), 1);
  const tag = opt("--tag");
  const out = opt("--out");
  const root = path.resolve(args[0] ?? ".");
  const changes = gitChanges(root, tag);
  if (md) {
    process.stdout.write(changes.items.map((s) => `- ${s}\n`).join(""));
    return;
  }
  const file = path.join(root, "docs", "about.json");
  if (!existsSync(file)) throw new Error(`${file}: none (the program's name, description, license)`);
  const about = JSON.parse(readFileSync(file, "utf8"));
  const dir = path.resolve(root, out ?? "dist");
  mkdirSync(dir, { recursive: true });
  // the family's license (View-Shell LICENSE.txt; the program's LICENSE is a copy of it), or the
  // program's own LICENSE when docs/about.json names its own license (CAD View: the GNU GPL)
  const license = licenseSource(root, about);
  if (license) copyFileSync(license, path.join(dir, "LICENSE.txt"));
  const version = gitVersion(root);
  writeFileSync(path.join(dir, "about.json"), JSON.stringify({ ...about, ...(version ? { version } : {}), changes }, null, 2) + "\n");
  console.log(`about: ${path.relative(root, path.join(dir, "about.json"))}, ${changes.items.length} changes since ${changes.since ?? "the start"}`);
}

if (process.argv[1] && realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) {
  try {
    main(process.argv.slice(2));
  } catch (e) {
    console.error(`about: ${e.message}`);
    process.exit(1);
  }
}
