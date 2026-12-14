// View-Shell/upgrade/server/web.ts: in every program as the submodule src/view-shell
// (upgrade/README.md); not changed in a program.
//
// The latest release of a public repository (<repository>-release) read from GitHub's web pages,
// the way a person reads it in the browser, not from api.github.com: the API answers 60
// questions an hour per address without a token, shared by every program of the family and every
// computer behind the same router, and once that is spent no update is seen; the pages have no
// such limit.
// - https://github.com/<owner>/<repo>/releases/latest redirects to …/releases/tag/<tag>: the tag
//   (a 404: no such repository, no public release)
// - https://github.com/<owner>/<repo>/releases.atom: an <entry> per release with its notes as
//   HTML; the notes of the tag, turned back into the text tools/mk_release.sh wrote (the table
//   "| `file` | size | `sha-256` |", the list "- …" under "## Zmiany / Changes")
// - the files: the rows of that table, fetched from …/releases/download/<tag>/<file>
// The answers are kept (`WebKept`, in the caller's cache file) and believed for FRESH_MS; a
// forced look (⟳) asks again. The redirect has no ETag; the feed's is sent back.
//
//   const rel = await webLatest("FITS-View-release", kept.web ??= {}, { force })

export const OWNER = "ArkadiuszRaj";
export const WEB = "https://github.com";

/** the answers believed this long (a forced look asks at once) */
/** under CHECK_MS of upgrade.ts: every check of a running program asks GitHub (the web pages: no limit of questions) */
export const FRESH_MS = 4 * 60000;

export interface WebAsset {
  name: string;
  size: number;
  /** …/releases/download/<tag>/<name>: no token, no API */
  url: string;
}

export interface WebRelease {
  repo: string;
  tag: string;
  url: string;
  /** the notes as text (markdown), as tools/mk_release.sh wrote them */
  notes: string;
  assets: WebAsset[];
}

/** what the web answered for a repository, and when; rel null: no public release (a 404) */
export interface WebKept {
  at: number;
  rel?: WebRelease | null;
  /** the ETag of the feed */
  etag?: string;
}

const HEADERS = { "User-Agent": "start-view-viewer" };

/** the address a file of a release is fetched from */
export const downloadUrl = (repo: string, tag: string, name: string) =>
  `${WEB}/${OWNER}/${repo}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(name)}`;

/** &lt; &amp; &#39; &#x27; … as the characters */
export function unescapeEntities(s: string): string {
  const named: Record<string, string> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'", nbsp: " " };
  return s.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] === "#") {
      const n = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : all;
    }
    return named[e.toLowerCase()] ?? all;
  });
}

/**
 * the HTML GitHub made of the notes, as text again: the table's rows "| `a` | b | `c` |", the
 * headings "## …", the list items "- …", `code`, the other tags left out, the entities unescaped
 */
export function notesFromHtml(html: string): string {
  const inline = (s: string) => s.replace(/<code>([\s\S]*?)<\/code>/g, "`$1`").replace(/<[^>]+>/g, "");
  const text = html
    .replace(/\r/g, "")
    .replace(/<tr>([\s\S]*?)<\/tr>/g, (_a, row: string) => {
      const cells = [...row.matchAll(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/g)].map((m) => inline(m[1] ?? "").trim());
      return `| ${cells.join(" | ")} |`;
    })
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/g, (_a, n: string, t: string) => `${"#".repeat(Number(n))} ${inline(t).trim()}`)
    .replace(/<li[^>]*>/g, "- ");
  return unescapeEntities(inline(text))
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** the files of the table in the notes: | `file` | size | `sha-256` | */
export function assetsInNotes(notes: string): { name: string; size: number }[] {
  const out: { name: string; size: number }[] = [];
  for (const l of notes.split("\n")) {
    const m = /^\|\s*`([^`]+)`\s*\|\s*([0-9]+)\s*\|\s*`?[0-9a-f]{64}`?\s*\|/.exec(l.trim());
    if (m?.[1]) out.push({ name: m[1], size: Number(m[2]) });
  }
  return out;
}

/** the releases of a feed (releases.atom): the tag, its page, its notes as text */
export function releasesOfAtom(xml: string): { tag: string; url: string; notes: string }[] {
  const out: { tag: string; url: string; notes: string }[] = [];
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const e = m[1] ?? "";
    const link = /<link[^>]*href="([^"]*\/releases\/tag\/([^"/]+))"/.exec(e);
    if (!link?.[1] || !link[2]) continue;
    const content = /<content[^>]*>([\s\S]*?)<\/content>/.exec(e)?.[1] ?? "";
    out.push({ tag: decodeURIComponent(unescapeEntities(link[2])), url: unescapeEntities(link[1]), notes: notesFromHtml(unescapeEntities(content)) });
  }
  return out;
}

/** the tag a …/releases/latest redirect points to (none: the repository has no release yet) */
export function tagOfLocation(location: string | null): string | undefined {
  const m = location ? /\/releases\/tag\/([^/?#]+)/.exec(location) : null;
  return m?.[1] ? decodeURIComponent(m[1]) : undefined;
}

/**
 * the latest release of a public repository from GitHub's web pages; null when it has none (no
 * such repository: a 404). `kept` (by repository) is read and filled: believed for FRESH_MS
 * unless forced; when the web fails, what was known before is given.
 */
export async function webLatest(
  repo: string,
  kept: Record<string, WebKept>,
  o: { force?: boolean; f?: typeof fetch; now?: () => number } = {},
): Promise<WebRelease | null> {
  const f = o.f ?? fetch;
  const now = o.now ?? Date.now;
  const k = kept[repo];
  if (k && k.rel !== undefined && !o.force && now() - k.at < FRESH_MS) return k.rel;
  try {
    const r = await f(`${WEB}/${OWNER}/${repo}/releases/latest`, { headers: HEADERS, redirect: "manual", signal: AbortSignal.timeout(8000) });
    if (r.status === 404) {
      kept[repo] = { at: now(), rel: null };
      return null;
    }
    if (r.status < 300 || r.status >= 400) throw new Error(`github.com: ${r.status} ${r.statusText}`.trim());
    const tag = tagOfLocation(r.headers.get("location"));
    // the repository with no release yet: …/releases
    if (!tag) {
      kept[repo] = { at: now(), rel: null };
      return null;
    }
    if (k?.rel && k.rel.tag === tag) {
      kept[repo] = { ...k, at: now() };
      return k.rel;
    }
    const feed = async (etag?: string) =>
      f(`${WEB}/${OWNER}/${repo}/releases.atom`, { headers: { ...HEADERS, ...(etag ? { "If-None-Match": etag } : {}) }, signal: AbortSignal.timeout(8000) });
    let a = await feed(k?.etag);
    // unchanged, yet the tag is not the one known: the whole feed again
    if (a.status === 304) a = await feed();
    if (!a.ok) throw new Error(`github.com: ${a.status} ${a.statusText}`.trim());
    const entry = releasesOfAtom(await a.text()).find((e) => e.tag === tag);
    const notes = entry?.notes ?? "";
    const rel: WebRelease = {
      repo,
      tag,
      url: `${WEB}/${OWNER}/${repo}/releases/tag/${encodeURIComponent(tag)}`,
      notes,
      assets: assetsInNotes(notes).map((x) => ({ ...x, url: downloadUrl(repo, tag, x.name) })),
    };
    kept[repo] = { at: now(), rel, ...(a.headers.get("etag") ? { etag: a.headers.get("etag")! } : {}) };
    return rel;
  } catch (e) {
    if (k?.rel) return k.rel;
    throw e;
  }
}

/** a file of a release by its address, no token (GitHub redirects to its storage) */
export function fetchWebAsset(url: string, signal?: AbortSignal): Promise<Response> {
  return fetch(url, { headers: HEADERS, signal });
}
