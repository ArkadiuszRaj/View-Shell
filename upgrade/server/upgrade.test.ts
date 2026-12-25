import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { appBundle, assetFor, installKind, latestRelease, newer, packageRoot, shaInNotes } from "./upgrade.js";

const names = ["fits-viewer_1.3_amd64.deb", "fits-viewer-1.3-x86_64.AppImage", "fits-viewer-1.3-win64.zip", "fits-viewer-1.3-win64-setup.exe", "fits-viewer-1.3-macos-arm64.tar.gz", "fits-viewer-1.3-macos-arm64.zip"];

describe("upgrade", () => {
  it("takes the package of the installation", () => {
    expect(assetFor("fits-viewer", "appimage", names, "x64")).toBe("fits-viewer-1.3-x86_64.AppImage");
    expect(assetFor("fits-viewer", "deb", names, "x64")).toBe("fits-viewer_1.3_amd64.deb");
    expect(assetFor("fits-viewer", "windows", names, "x64")).toBe("fits-viewer-1.3-win64-setup.exe");
    expect(assetFor("fits-viewer", "mac", names, "arm64")).toBe("fits-viewer-1.3-macos-arm64.tar.gz");
    expect(assetFor("fits-viewer", "macapp", names, "arm64")).toBe("fits-viewer-1.3-macos-arm64.zip");
    expect(assetFor("fits-viewer", "macapp", names, "x64")).toBeUndefined();
    expect(assetFor("fits-viewer", "other", names, "x64")).toBeUndefined();
    // the tar.gz's installation, a release of the .zip alone: the application
    expect(assetFor("fits-viewer", "mac", ["fits-viewer-1.4-macos-x64.zip", "fits-viewer-1.4-macos-arm64.zip"], "x64")).toBe("fits-viewer-1.4-macos-x64.zip");
    expect(assetFor("fits", "appimage", names, "x64")).toBeUndefined();
  });
  it("compares versions by their numbers", () => {
    expect(newer("1.3", "1.2")).toBe(true);
    expect(newer("1.10", "1.9")).toBe(true);
    expect(newer("1.2", "1.2+3.gabc1234")).toBe(false);
    expect(newer("1.2", "1.3")).toBe(false);
  });
  it("of the same numbers, the release is newer than what came before it", () => {
    expect(newer("1.2", "1.2-rc1")).toBe(true);
    expect(newer("v1.2", "1.2rc1+4.gabc1234")).toBe(true);
    expect(newer("1.2-rc1", "1.2")).toBe(false);
    expect(newer("1.2-rc2", "1.2-rc1")).toBe(true);
    expect(newer("1.2-rc10", "1.2-rc9")).toBe(true);
    expect(newer("1.2-rc1", "1.2-rc1")).toBe(false);
    expect(newer("1.2-rc1", "1.2-beta3")).toBe(true);
    expect(newer("1.3-rc1", "1.2")).toBe(true);
    expect(newer("1.2.0", "1.2")).toBe(false);
  });
  it("reads the SHA-256 of the notes", () => {
    const notes = "| `fits-viewer-1.3-x86_64.AppImage` | 1 | `" + "a".repeat(64) + "` |";
    expect(shaInNotes(notes, "fits-viewer-1.3-x86_64.AppImage")).toBe("a".repeat(64));
    expect(shaInNotes(notes, "fits-viewer_1.3_amd64.deb")).toBeUndefined();
  });
  it("knows the installation", () => {
    expect(installKind("fits-viewer", "/opt/fits-viewer/lib/fits-viewer", {}, "linux")).toBe("deb");
    expect(installKind("fits-viewer", process.cwd(), {}, "linux")).toBe("other");
    // an AppImage: its file, and this one's files where it is mounted
    const self = fileURLToPath(import.meta.url);
    const mount = path.dirname(self);
    expect(installKind("fits-viewer", path.join(mount, "usr/lib/fits-viewer"), { APPIMAGE: self, APPDIR: mount }, "linux")).toBe("appimage");
    // started from the terminal of another AppImage ($APPIMAGE inherited): not that one's to replace
    expect(installKind("fits-viewer", "/opt/fits-viewer/lib/fits-viewer", { APPIMAGE: self }, "linux")).toBe("deb");
    expect(installKind("fits-viewer", "/opt/fits-viewer/lib/fits-viewer", { APPIMAGE: self, APPDIR: mount }, "linux")).toBe("deb");
    expect(installKind("fits-viewer", mount + "-other/usr/lib/fits-viewer", { APPIMAGE: self, APPDIR: mount }, "linux")).toBe("other");
    expect(packageRoot(process.cwd() + "/src/server")).toBe(process.cwd());
  });
  it("knows the application of the .zip on a Mac, not one macOS runs from a copy", async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs");
    const os = (await import("node:os")).default;
    const dir = mkdtempSync(path.join(os.tmpdir(), "selforge-app-"));
    try {
      const app = (at: string) => {
        mkdirSync(path.join(at, "Contents/Resources/lib/fits-viewer"), { recursive: true });
        writeFileSync(path.join(at, "Contents/Info.plist"), "<plist/>");
        return path.join(at, "Contents/Resources/lib/fits-viewer");
      };
      const root = app(path.join(dir, "Applications/FITS View.app"));
      expect(installKind("fits-viewer", root, {}, "darwin")).toBe("macapp");
      expect(appBundle("fits-viewer", root)).toBe(path.join(dir, "Applications/FITS View.app"));
      expect(installKind("fits-viewer", root, {}, "linux")).toBe("other");
      expect(installKind("pdf-viewer", root, {}, "darwin")).toBe("other");
      expect(installKind("fits-viewer", app(path.join(dir, "AppTranslocation/X/d/FITS View.app")), {}, "darwin")).toBe("other");
      expect(installKind("fits-viewer", path.join(dir, "FITS View/Contents/Resources/lib/fits-viewer"), {}, "darwin")).toBe("other");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("the install as root, from root's own copy", () => {
  it("macOS: install.sh run, and root's copy away after it (also when it fails)", async () => {
    const { execFileSync } = await import("node:child_process");
    const { mkdtempSync, mkdirSync, writeFileSync, readdirSync, rmSync } = await import("node:fs");
    const { createHash } = await import("node:crypto");
    const os = (await import("node:os")).default;
    const { MAC_ROOT_SH } = await import("./upgrade.js");
    const dir = mkdtempSync(path.join(os.tmpdir(), "selforge-up-"));
    try {
      const tmp = path.join(dir, "tmp");
      mkdirSync(tmp);
      // the script with the tools of this machine: its steps are the same
      const script = MAC_ROOT_SH.replace("/private/tmp", tmp).replace("/usr/bin/shasum -a 256", "sha256sum").replace("/usr/bin/tar", "tar");
      expect(script).not.toBe(MAC_ROOT_SH);
      const pack = (body: string): [string, string] => {
        mkdirSync(path.join(dir, "pkg/app"), { recursive: true });
        writeFileSync(path.join(dir, "pkg/app/install.sh"), body);
        const f = path.join(dir, "p.tar.gz");
        execFileSync("tar", ["-czf", f, "-C", path.join(dir, "pkg"), "app"]);
        return [f, createHash("sha256").update(execFileSync("cat", [f])).digest("hex")];
      };
      const [ok, okSha] = pack("echo installed from $0\n");
      expect(execFileSync("/bin/sh", ["-c", script, "sh", ok, okSha], { encoding: "utf8" })).toMatch(/^installed from .*\/app\/install\.sh$/m);
      expect(readdirSync(tmp)).toEqual([]);
      const [bad, badSha] = pack("exit 7\n");
      let code = 0;
      try {
        execFileSync("/bin/sh", ["-c", script, "sh", bad, badSha], { stdio: "pipe" });
      } catch (e) {
        code = (e as { status: number }).status;
      }
      expect(code).toBe(7);
      expect(readdirSync(tmp)).toEqual([]);
      expect(() => execFileSync("/bin/sh", ["-c", script, "sh", ok, "0".repeat(64)], { stdio: "pipe" })).toThrow();
      expect(readdirSync(tmp)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("macOS application: the new .app in the place of the old one, the old one back when it fails", async () => {
    const { execFileSync } = await import("node:child_process");
    const { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } = await import("node:fs");
    const { createHash } = await import("node:crypto");
    const os = (await import("node:os")).default;
    const { MAC_APP_SH } = await import("./upgrade.js");
    const dir = mkdtempSync(path.join(os.tmpdir(), "selforge-app-"));
    try {
      const tmp = path.join(dir, "tmp");
      mkdirSync(tmp);
      const script = MAC_APP_SH.replace("/private/tmp", tmp)
        .replace("/usr/bin/shasum -a 256", "sha256sum")
        .replace('/usr/bin/ditto -x -k "$d/package.zip" "$d/new"', 'unzip -q "$d/package.zip" -d "$d/new"')
        .replace('/usr/bin/ditto "$a" "$3.new"', 'cp -R "$a" "$3.new"');
      expect(script).not.toContain("ditto");
      const bundle = path.join(dir, "Applications/FITS View.app");
      mkdirSync(path.join(bundle, "Contents"), { recursive: true });
      writeFileSync(path.join(bundle, "Contents/Info.plist"), "old");
      writeFileSync(path.join(bundle, "Contents/gone"), "only in the old one");
      const pack = (plist?: string): [string, string] => {
        rmSync(path.join(dir, "pkg"), { recursive: true, force: true });
        mkdirSync(path.join(dir, "pkg/FITS View.app/Contents"), { recursive: true });
        if (plist) writeFileSync(path.join(dir, "pkg/FITS View.app/Contents/Info.plist"), plist);
        else writeFileSync(path.join(dir, "pkg/FITS View.app/Contents/other"), "x");
        const f = path.join(dir, "p.zip");
        rmSync(f, { force: true });
        execFileSync("zip", ["-qry", f, "FITS View.app"], { cwd: path.join(dir, "pkg") });
        return [f, createHash("sha256").update(readFileSync(f)).digest("hex")];
      };
      const sh = (f: string, sha: string) => execFileSync("/bin/sh", ["-c", script, "sh", f, sha, bundle, ""], { stdio: "pipe" });
      // not the package checked, no application in it: the old one left as it was
      const [bad, badSha] = pack();
      expect(() => sh(bad, "0".repeat(64))).toThrow();
      expect(() => sh(bad, badSha)).toThrow();
      expect(readFileSync(path.join(bundle, "Contents/Info.plist"), "utf8")).toBe("old");
      const [ok, okSha] = pack("new");
      sh(ok, okSha);
      expect(readFileSync(path.join(bundle, "Contents/Info.plist"), "utf8")).toBe("new");
      expect(readdirSync(path.join(bundle, "Contents"))).toEqual(["Info.plist"]);
      expect(readdirSync(path.join(dir, "Applications"))).toEqual(["FITS View.app"]);
      expect(readdirSync(tmp)).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
  it("installs the copy only when it is the package checked", async () => {
    const { execFileSync } = await import("node:child_process");
    const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
    const { createHash } = await import("node:crypto");
    const os = (await import("node:os")).default;
    const path = (await import("node:path")).default;
    const { DEB_ROOT_SH } = await import("./upgrade.js");
    const dir = mkdtempSync(path.join(os.tmpdir(), "selforge-up-"));
    try {
      const f = path.join(dir, "x.deb");
      writeFileSync(f, "package");
      const sha = createHash("sha256").update("package").digest("hex");
      const script = DEB_ROOT_SH.replace("/usr/bin/apt-get install", "echo apt-get install");
      const out = execFileSync("/bin/sh", ["-c", script, "sh", f, sha], { encoding: "utf8" });
      expect(out).toMatch(/^apt-get install -y --allow-downgrades \/var\/tmp\/upgrade\.\w+\/package\.deb$/m);
      expect(() => execFileSync("/bin/sh", ["-c", script, "sh", f, "0".repeat(64)], { stdio: "pipe" })).toThrow();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("latestRelease", () => {
  const feed = readFileSync(fileURLToPath(new URL("./fixtures/FITS-View-release.atom", import.meta.url)), "utf8");
  it("reads <repo>-release from the web, no API, its answer believed a while; the private repository by the API only with a token", async () => {
    const { mkdtempSync, rmSync } = await import("node:fs");
    const os = await import("node:os");
    const dir = mkdtempSync(path.join(os.tmpdir(), "upgrade-web-"));
    const file = path.join(dir, "kept.json");
    const asked: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      const auth = !!(init?.headers as Record<string, string>)?.Authorization;
      asked.push(url.replace(/^https:\/\/[^/]+\/(repos\/)?[^/]+\//, "") + (auth ? " (token)" : ""));
      if (url === "https://github.com/ArkadiuszRaj/FITS-View-release/releases/latest")
        return new Response(null, { status: 302, headers: { location: "https://github.com/ArkadiuszRaj/FITS-View-release/releases/tag/v1.7" } });
      if (url.endsWith("FITS-View-release/releases.atom")) return new Response(feed, { status: 200, headers: { etag: 'W/"f"' } });
      if (url.startsWith("https://github.com/")) return new Response("", { status: 404 });
      return new Response(JSON.stringify({ tag_name: "v2.0", html_url: "https://x/v2.0", body: "", assets: [{ id: 7, name: "x", size: 1 }] }), { status: 200 });
    }) as typeof fetch;
    const none = async () => undefined;
    try {
      const r = await latestRelease("FITS-View", file, f, none);
      expect(r?.tag).toBe("v1.7");
      expect(r?.assets.find((a) => a.name === "fits-viewer-1.7-x86_64.AppImage")).toEqual({
        name: "fits-viewer-1.7-x86_64.AppImage",
        size: 47815160,
        url: "https://github.com/ArkadiuszRaj/FITS-View-release/releases/download/v1.7/fits-viewer-1.7-x86_64.AppImage",
      });
      expect(shaInNotes(r!.notes, "fits-viewer-1.7-x86_64.AppImage")).toBe("1eed8aeed4a07d7da8053feba29397713ed4f3c26d3974ab4587f6c80233bedb");
      expect(asked).toEqual(["FITS-View-release/releases/latest", "FITS-View-release/releases.atom"]);
      // believed a while, between runs too; forced: the redirect only (the same tag)
      asked.length = 0;
      expect((await latestRelease("FITS-View", file, f, none))?.tag).toBe("v1.7");
      expect(asked).toEqual([]);
      expect((await latestRelease("FITS-View", file, f, none, true))?.notes).toBe(r?.notes);
      expect(asked).toEqual(["FITS-View-release/releases/latest"]);
      // no public release: without a token nothing more; with one the API of the repository
      asked.length = 0;
      expect(await latestRelease("X", file, f, none)).toBeUndefined();
      expect(asked).toEqual(["X-release/releases/latest"]);
      asked.length = 0;
      expect((await latestRelease("X", file, f, async () => "t"))?.assets).toEqual([{ id: 7, name: "x", size: 1 }]);
      expect(asked).toEqual(["X/releases/latest (token)"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("the token's limit pauses only the API", async () => {
    const { mkdtempSync, rmSync } = await import("node:fs");
    const os = await import("node:os");
    const dir = mkdtempSync(path.join(os.tmpdir(), "upgrade-limit-"));
    const file = path.join(dir, "kept.json");
    const reset = Math.floor(Date.now() / 1000) + 3600;
    let pub = false;
    const asked: string[] = [];
    const f = (async (url: string) => {
      asked.push(url);
      if (url.endsWith("/releases/latest") && url.startsWith("https://github.com/"))
        return pub ? new Response(null, { status: 302, headers: { location: "https://github.com/ArkadiuszRaj/X-release/releases/tag/v1.4" } }) : new Response("", { status: 404 });
      if (url.endsWith(".atom")) return new Response("<feed></feed>", { status: 200 });
      return new Response("", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) } });
    }) as typeof fetch;
    const tok = async () => "t";
    try {
      await expect(latestRelease("X", file, f, tok)).rejects.toThrow(/of the token/);
      expect(JSON.parse(readFileSync(file, "utf8"))).toMatchObject({ pausedToken: reset * 1000 });
      asked.length = 0;
      await expect(latestRelease("X", file, f, tok)).rejects.toThrow(/of the token/);
      expect(asked).toEqual([]); // the 404 believed, the API paused
      pub = true;
      expect((await latestRelease("X", file, f, tok, true))?.tag).toBe("v1.4");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
