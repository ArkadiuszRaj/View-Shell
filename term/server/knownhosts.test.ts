import { describe, expect, it } from "vitest";
import { checkHostKey, fingerprint, hostToken, keyTypeOf, knownHostsLine, knownTypes, parseKnownHosts } from "./knownhosts";

function blob(type: string, body: string): Buffer {
  const t = Buffer.from(type);
  const len = Buffer.alloc(4);
  len.writeUInt32BE(t.length);
  return Buffer.concat([len, t, Buffer.from(body)]);
}

const K1 = blob("ssh-ed25519", "key-one");
const K2 = blob("ssh-ed25519", "key-two");
const R1 = blob("ssh-rsa", "rsa-one");

describe("known_hosts", () => {
  const text = [
    `lyra,192.168.1.50 ${keyTypeOf(K1)} ${K1.toString("base64")}`,
    `[build.lan]:2222 ssh-rsa ${R1.toString("base64")}`,
    knownHostsLine("hashed.example", K2),
    `*.wild ssh-ed25519 ${K1.toString("base64")}`,
    `@revoked * ssh-ed25519 ${blob("ssh-ed25519", "bad").toString("base64")}`,
    `# comment`,
  ].join("\n");
  const entries = parseKnownHosts(text);

  it("tokens", () => {
    expect(hostToken("a", 22)).toBe("a");
    expect(hostToken("a", 2222)).toBe("[a]:2222");
  });
  it("knows, refuses a changed key, tells an unknown host", () => {
    expect(checkHostKey(entries, "lyra", K1)).toBe("ok");
    expect(checkHostKey(entries, "192.168.1.50", K2)).toBe("changed");
    expect(checkHostKey(entries, "other", K1)).toBe("unknown");
    expect(checkHostKey(entries, "[build.lan]:2222", R1)).toBe("ok");
    expect(checkHostKey(entries, "build.lan", R1)).toBe("unknown");
  });
  it("another type of key is not a change", () => {
    expect(checkHostKey(entries, "[build.lan]:2222", K1)).toBe("unknown");
    expect(knownTypes(entries, "[build.lan]:2222")).toEqual(["ssh-rsa"]);
  });
  it("hashed names, wildcards, revoked", () => {
    expect(checkHostKey(entries, "hashed.example", K2)).toBe("ok");
    expect(checkHostKey(entries, "hashed.example", K1)).toBe("changed");
    expect(checkHostKey(entries, "x.wild", K1)).toBe("ok");
    expect(checkHostKey(entries, "any", blob("ssh-ed25519", "bad"))).toBe("revoked");
  });
  it("fingerprint as ssh-keygen -l", () => {
    expect(fingerprint(K1)).toMatch(/^SHA256:[A-Za-z0-9+/]{43}$/);
  });
});

describe("a revoked key", () => {
  it("is refused even after a line that accepts it", () => {
    const k = blob("ssh-ed25519", "k");
    const e = parseKnownHosts(`host ssh-ed25519 ${k.toString("base64")}\n@revoked other ssh-ed25519 ${k.toString("base64")}\n`);
    expect(checkHostKey(e, "host", k)).toBe("revoked");
  });
});
