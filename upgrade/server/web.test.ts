// upgrade/server/web.ts: the latest release from GitHub's web pages; fixtures/FITS-View-release.atom
// is a real feed of a -release repository (its first two entries), no network in the tests
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { changesInNotes } from "../../about/server/about.js";
import { shaInNotes } from "./upgrade.js";
import { FRESH_MS, type WebKept, assetsInNotes, notesFromHtml, releasesOfAtom, tagOfLocation, webLatest } from "./web.js";

const feed = readFileSync(fileURLToPath(new URL("./fixtures/FITS-View-release.atom", import.meta.url)), "utf8");

describe("the feed of the releases", () => {
  it("gives each release with its notes as text again", () => {
    const rels = releasesOfAtom(feed);
    expect(rels.map((r) => r.tag)).toEqual(["v1.7", "v1.6"]);
    expect(rels[0]!.url).toBe("https://github.com/ArkadiuszRaj/FITS-View-release/releases/tag/v1.7");
    const notes = rels[0]!.notes;
    expect(notes).toContain("| `fits-viewer-1.7-x86_64.AppImage` | 47815160 | `1eed8aeed4a07d7da8053feba29397713ed4f3c26d3974ab4587f6c80233bedb` |");
    expect(notes).toContain("## Zmiany / Changes");
    expect(notes).toContain("-p '<file>'"); // entities unescaped, tags left out
    expect(notes).not.toMatch(/<\/?(li|td|code|p)>|&lt;|&amp;/);
    expect(shaInNotes(notes, "fits-viewer_1.7_amd64.deb")).toBe("684ed271c75adcd47dafa9db75c8711aca698bd9762c31a1d9cbb4bb1ab39f0a");
    expect(assetsInNotes(notes)).toEqual([
      { name: "fits-viewer_1.7_amd64.deb", size: 34822696 },
      { name: "fits-viewer-1.7-macos-arm64.tar.gz", size: 44280180 },
      { name: "fits-viewer-1.7-win64-setup.exe", size: 28123865 },
      { name: "fits-viewer-1.7-win64.zip", size: 41089185 },
      { name: "fits-viewer-1.7-x86_64.AppImage", size: 47815160 },
    ]);
    const changes = changesInNotes(notes);
    expect(changes[0]).toBe("View-Shell moved to 6d34ba4: the manual's PDF check samples the words of the text");
    expect(changes).toHaveLength(6);
  });
  it("reads the markdown of the API the same", () => {
    expect(assetsInNotes("| file | size (bytes) | sha-256 |\n| `a-1.AppImage` | 12 | `" + "b".repeat(64) + "` |")).toEqual([{ name: "a-1.AppImage", size: 12 }]);
    expect(notesFromHtml("<h2>Zmiany / Changes</h2>\n<ul>\n<li>a &amp;&amp; b</li>\n</ul>")).toBe("## Zmiany / Changes\n\n- a && b");
  });
  it("takes the tag of the redirect of releases/latest", () => {
    expect(tagOfLocation("https://github.com/o/R-release/releases/tag/v0.7")).toBe("v0.7");
    expect(tagOfLocation("https://github.com/o/R-release/releases")).toBeUndefined();
    expect(tagOfLocation(null)).toBeUndefined();
  });
});

describe("webLatest", () => {
  const latest = (tag: string) => new Response(null, { status: 302, headers: { location: `https://github.com/ArkadiuszRaj/FITS-View-release/releases/tag/${tag}` } });
  it("the tag from the redirect, the notes from the feed (its ETag sent back), believed for a while, the web failing: what was known", async () => {
    const asked: string[] = [];
    let tag = "v1.7";
    let down = false;
    const f = (async (url: string, init?: RequestInit) => {
      const etag = (init?.headers as Record<string, string>)["If-None-Match"];
      asked.push(url.replace("https://github.com/ArkadiuszRaj/", "") + (etag ? ` (${etag})` : ""));
      if (down) throw new Error("offline");
      if (url.endsWith("/releases/latest")) return latest(tag);
      return etag === 'W/"a"' ? new Response(null, { status: 304 }) : new Response(feed, { status: 200, headers: { etag: 'W/"a"' } });
    }) as typeof fetch;
    let t = 1_000_000;
    const now = () => t;
    const kept: Record<string, WebKept> = {};
    const r = await webLatest("FITS-View-release", kept, { f, now });
    expect(r?.tag).toBe("v1.7");
    expect(r?.assets[0]?.url).toBe("https://github.com/ArkadiuszRaj/FITS-View-release/releases/download/v1.7/fits-viewer_1.7_amd64.deb");
    expect(kept["FITS-View-release"]?.etag).toBe('W/"a"');
    t += FRESH_MS - 1;
    await webLatest("FITS-View-release", kept, { f, now });
    expect(asked).toEqual(["FITS-View-release/releases/latest", "FITS-View-release/releases.atom"]);
    // a new tag: the feed asked with its ETag; unchanged (304) yet another tag: asked whole
    t += 2;
    tag = "v1.6";
    asked.length = 0;
    expect((await webLatest("FITS-View-release", kept, { f, now }))?.assets[0]?.name).toBe("fits-viewer_1.6_amd64.deb");
    expect(asked).toEqual(["FITS-View-release/releases/latest", 'FITS-View-release/releases.atom (W/"a")', "FITS-View-release/releases.atom"]);
    down = true;
    expect((await webLatest("FITS-View-release", kept, { f, now, force: true }))?.tag).toBe("v1.6");
    await expect(webLatest("Other-release", kept, { f, now })).rejects.toThrow(/offline/);
  });
  it("a 404 or a repository without a release: null", async () => {
    const kept: Record<string, WebKept> = {};
    expect(await webLatest("A-release", kept, { f: (async () => new Response("", { status: 404 })) as unknown as typeof fetch })).toBeNull();
    expect(kept["A-release"]?.rel).toBeNull();
    const none = (async () => new Response(null, { status: 302, headers: { location: "https://github.com/ArkadiuszRaj/B-release/releases" } })) as unknown as typeof fetch;
    expect(await webLatest("B-release", kept, { f: none })).toBeNull();
  });
});
