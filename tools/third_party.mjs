#!/usr/bin/env node
// View-Shell/tools/third_party.mjs: THIRD-PARTY-NOTICES of a package of the program (README:
// "Licenses"). In every program as src/view-shell/tools/third_party.mjs; not changed there.
//
//   node src/view-shell/tools/third_party.mjs ROOT --out FILE [--name "FITS View"] [--version V]
//        [--node 22.23.3 --node-license lib/node/LICENSE]
//
// Written by the program's packaging/package.sh when it stages a package, beside LICENSE: every
// component of other authors the package carries, with its version, its license and the text of
// its license (MIT, BSD and Apache want their notices shipped):
// - the bundled Node.js runtime (--node, its LICENSE: --node-license);
// - the production node_modules (package-lock.json: what is not `dev`);
// - what the page's bundle took from node_modules (React and the like are devDependencies, but
//   vite puts them into dist/client): the packages imported by src/client, src/shared and
//   View-Shell's shell/ and upgrade/client, with what they depend on;
// - ROOT/packaging/third-party.txt, when the program has one (components not from npm: a
//   library of the agent, data files), appended as it is.
// Any e-mail address is left out (the names in the copyright lines stay).

import { existsSync, realpathSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EMAIL = /\s*<?[\w.+-]+@[\w-]+(\.[\w-]+)+>?/g;
const LICENSE_FILE = /^(licen[cs]e|copying|notice)([.-].*)?$/i;
/** where the page's sources are: their imports of node_modules are in its bundle */
const CLIENT = ["src/client", "src/shared", "src/view-shell/shell", "src/view-shell/upgrade/client"];

export function noEmail(s) {
  return s.replace(EMAIL, "");
}

/** the packages a source imports (bare specifiers, not `import type`) */
export function importsOf(src) {
  const out = new Set();
  const re = /(?:^|[\s;])(?:import|export)\s+(?!type\s)(?:[^"';]*?\sfrom\s+)?["']([^"'.][^"']*)["']|import\(\s*["']([^"'.][^"']*)["']\s*\)/g;
  for (const m of src.matchAll(re)) {
    const spec = m[1] ?? m[2];
    if (!spec || spec.startsWith("node:") || spec.startsWith("/") || spec.startsWith("virtual:")) continue;
    const parts = spec.split("/");
    out.add(spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0]);
  }
  return out;
}

function sources(dir, files = []) {
  if (!existsSync(dir)) return files;
  for (const n of readdirSync(dir)) {
    const p = path.join(dir, n);
    if (n === "node_modules" || n.startsWith(".")) continue;
    if (statSync(p).isDirectory()) sources(p, files);
    else if (/\.(tsx?|jsx?|mjs)$/.test(n) && !/\.test\./.test(n)) files.push(p);
  }
  return files;
}

/** the lock's key of `dep` as required from the package at `from` (npm's lookup upwards) */
function resolve(lock, from, dep) {
  for (let base = from; ; ) {
    const key = `${base ? base + "/" : ""}node_modules/${dep}`;
    if (lock[key]) return key;
    if (!base) return undefined;
    const i = base.lastIndexOf("/node_modules/");
    base = i < 0 ? "" : base.slice(0, i);
  }
}

/** the components of node_modules: production ones and what the page's bundle took */
export function components(root) {
  const lockFile = path.join(root, "package-lock.json");
  if (!existsSync(lockFile)) return [];
  const lock = JSON.parse(readFileSync(lockFile, "utf8")).packages ?? {};
  const keys = new Set();
  const add = (key) => {
    if (!key || keys.has(key)) return;
    keys.add(key);
    const p = lock[key];
    for (const d of Object.keys({ ...p.dependencies, ...p.optionalDependencies, ...p.peerDependencies })) add(resolve(lock, key, d));
  };
  for (const [key, p] of Object.entries(lock)) if (key && !p.dev && !p.link && key.includes("node_modules/")) add(key);
  for (const dir of CLIENT) for (const f of sources(path.join(root, dir))) for (const name of importsOf(readFileSync(f, "utf8"))) add(resolve(lock, "", name));
  const out = new Map();
  for (const key of keys) {
    const dir = path.join(root, key);
    if (!existsSync(path.join(dir, "package.json"))) continue; // an optional one of another platform
    const pkg = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
    const name = pkg.name ?? key.split("node_modules/").pop();
    const id = `${name}@${pkg.version}`;
    if (out.has(id)) continue;
    const license =
      typeof pkg.license === "string" ? pkg.license : pkg.license?.type ?? (Array.isArray(pkg.licenses) ? pkg.licenses.map((l) => l.type ?? l).join(" OR ") : "see its files");
    const repo = typeof pkg.repository === "string" ? pkg.repository : pkg.repository?.url;
    const texts = readdirSync(dir)
      .filter((n) => LICENSE_FILE.test(n) && statSync(path.join(dir, n)).isFile())
      .sort()
      .map((n) => readFileSync(path.join(dir, n), "utf8").trim());
    out.set(id, { name, version: pkg.version, license, url: pkg.homepage ?? repo?.replace(/^git\+/, "").replace(/\.git$/, ""), texts });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function notices(root, o = {}) {
  const rule = "-".repeat(78);
  const parts = [
    `THIRD-PARTY-NOTICES${o.name ? ` — ${o.name}${o.version ? " " + o.version : ""}` : ""}`,
    "",
    "The program contains these components of other authors, under their own licenses (LICENSE,",
    "point 5). Program zawiera te składniki innych autorów, na ich własnych licencjach.",
  ];
  const entry = (title, url, texts) => {
    parts.push("", rule, title);
    if (url) parts.push(url);
    for (const t of texts) parts.push("", t);
  };
  if (o.node) entry(`Node.js ${o.node} — MIT (the runtime; its bundled components under the licenses listed in its text)`, "https://nodejs.org", o.nodeLicense && existsSync(o.nodeLicense) ? [readFileSync(o.nodeLicense, "utf8").trim()] : []);
  for (const c of components(root)) entry(`${c.name} ${c.version} — ${c.license}`, c.url, c.texts);
  const extra = path.join(root, "packaging", "third-party.txt");
  if (existsSync(extra)) parts.push("", rule, readFileSync(extra, "utf8").trim());
  return noEmail(parts.join("\n")) + "\n";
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
  const out = opt("--out");
  const o = { name: opt("--name"), version: opt("--version"), node: opt("--node"), nodeLicense: opt("--node-license") };
  const root = path.resolve(args[0] ?? ".");
  const text = notices(root, o);
  if (out) writeFileSync(out, text);
  else process.stdout.write(text);
}

if (process.argv[1] && realpathSync(path.resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
