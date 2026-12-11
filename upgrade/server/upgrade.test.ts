import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { assetFor, installKind, latestRelease, newer, packageRoot, shaInNotes } from "./upgrade.js";

const names = ["fits-viewer_1.3_amd64.deb", "fits-viewer-1.3-x86_64.AppImage", "fits-viewer-1.3-win64.zip", "fits-viewer-1.3-win64-setup.exe", "fits-viewer-1.3-macos-arm64.tar.gz"];

describe("upgrade", () => {
  it("takes the package of the installation", () => {
    expect(assetFor("fits-viewer", "appimage", names, "x64")).toBe("fits-viewer-1.3-x86_64.AppImage");
    expect(assetFor("fits-viewer", "deb", names, "x64")).toBe("fits-viewer_1.3_amd64.deb");
    expect(assetFor("fits-viewer", "windows", names, "x64")).toBe("fits-viewer-1.3-win64-setup.exe");
    expect(assetFor("fits-viewer", "mac", names, "arm64")).toBe("fits-viewer-1.3-macos-arm64.tar.gz");
    expect(assetFor("fits-viewer", "other", names, "x64")).toBeUndefined();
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
  it("asks GitHub only what may have changed, between runs too", async () => {
    const { mkdtempSync, rmSync } = await import("node:fs");
    const os = await import("node:os");
    const dir = mkdtempSync(path.join(os.tmpdir(), "upgrade-ask-"));
    const file = path.join(dir, "kept.json");
    const was = process.env.GITHUB_TOKEN;
    process.env.GITHUB_TOKEN = "t";
    const asked: string[] = [];
    const body = { tag_name: "v1.3", html_url: "https://x/v1.3", body: "", assets: [] };
    // the public repository has no release; the private one has, then answers "unchanged"
    const f = (async (url: string, init?: { headers?: Record<string, string> }) => {
      asked.push(url.replace(/^.*\/repos\/[^/]+\//, "") + (init?.headers?.["If-None-Match"] ? " (etag)" : ""));
      if (url.includes("-release/")) return new Response("", { status: 404 });
      if (init?.headers?.["If-None-Match"] === '"e1"') return new Response(null, { status: 304 });
      return new Response(JSON.stringify(body), { status: 200, headers: { etag: '"e1"' } });
    }) as typeof fetch;
    try {
      expect((await latestRelease("X", file, f))?.tag).toBe("v1.3");
      expect((await latestRelease("X", file, f))?.tag).toBe("v1.3");
      // the 404 believed for an hour; the second answer an unchanged one (not counted)
      expect(asked).toEqual(["X-release/releases/latest", "X/releases/latest", "X/releases/latest (etag)"]);
    } finally {
      if (was === undefined) delete process.env.GITHUB_TOKEN;
      else process.env.GITHUB_TOKEN = was;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("the limit without a token does not stop the question asked with one, nor the other way round", async () => {
    const { mkdtempSync, readFileSync, rmSync, writeFileSync } = await import("node:fs");
    const os = await import("node:os");
    const dir = mkdtempSync(path.join(os.tmpdir(), "upgrade-limit-"));
    const file = path.join(dir, "kept.json");
    const reset = Math.floor(Date.now() / 1000) + 3600;
    const asked: string[] = [];
    let limited = (_auth: boolean) => true;
    let release = true;
    const f = (async (url: string, init?: { headers?: Record<string, string> }) => {
      const auth = !!init?.headers?.Authorization;
      asked.push(url.replace(/^.*\/repos\/[^/]+\//, "") + (auth ? " (token)" : ""));
      if (limited(auth)) return new Response("", { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) } });
      if (!release && url.includes("-release/")) return new Response("", { status: 404 });
      return new Response(JSON.stringify({ tag_name: "v1.4", html_url: "https://x/v1.4", body: "", assets: [] }), { status: 200 });
    }) as typeof fetch;
    const none = async () => undefined;
    const tok = async () => "t";
    const kept = () => JSON.parse(readFileSync(file, "utf8")) as { pausedUntil?: number; pausedToken?: number };
    try {
      // without a token: the limit reached, kept as the pause without a token
      limited = (auth) => !auth;
      await expect(latestRelease("X", file, f, none)).rejects.toThrow(/without a token/);
      expect(kept().pausedUntil).toBe(reset * 1000);
      // still paused without a token: nothing asked
      asked.length = 0;
      await expect(latestRelease("X", file, f, none)).rejects.toThrow(/without a token/);
      expect(asked).toEqual([]);
      // with a token the release is asked all the same (<repo>-release with the token)
      expect((await latestRelease("X", file, f, tok))?.tag).toBe("v1.4");
      expect(asked).toEqual(["X-release/releases/latest (token)"]);
      // the token's own limit kept apart: it does not pause the questions without one
      rmSync(file);
      limited = (auth) => auth;
      release = false;
      asked.length = 0;
      await expect(latestRelease("X", file, f, tok)).rejects.toThrow(/of the token/);
      expect(asked).toEqual(["X-release/releases/latest", "X/releases/latest (token)"]);
      expect(kept()).toMatchObject({ pausedToken: reset * 1000 });
      expect(kept().pausedUntil).toBeUndefined();
      // the token paused: the public repository asked without it; its release found there
      release = true;
      asked.length = 0;
      writeFileSync(file, JSON.stringify({ pausedToken: reset * 1000 }));
      expect((await latestRelease("X", file, f, tok))?.tag).toBe("v1.4");
      expect(asked).toEqual(["X-release/releases/latest"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
