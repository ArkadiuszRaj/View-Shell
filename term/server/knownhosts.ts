// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// known_hosts as OpenSSH keeps it: the key of a host checked before anything is sent to it.
// Plain and hashed (|1|salt|hash) names, [host]:port, wildcards, @revoked; @cert-authority
// lines are not used.

import { createHash, createHmac, randomBytes } from "node:crypto";
import { hostMatches } from "../shared/sshconfig.js";

export interface KnownEntry {
  marker?: "revoked" | "cert-authority";
  hosts: string[];
  type: string;
  key: Buffer;
}

export type HostKeyVerdict = "ok" | "unknown" | "changed" | "revoked";

export function parseKnownHosts(text: string): KnownEntry[] {
  const out: KnownEntry[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/\s+/);
    let marker: KnownEntry["marker"];
    if (parts[0].startsWith("@")) {
      const m = parts.shift()!.slice(1);
      if (m !== "revoked" && m !== "cert-authority") continue;
      marker = m;
    }
    if (parts.length < 3) continue;
    out.push({ marker, hosts: parts[0].split(","), type: parts[1], key: Buffer.from(parts[2], "base64") });
  }
  return out;
}

/** the name of a host in known_hosts: host, or [host]:port when the port is not 22 */
export function hostToken(host: string, port: number): string {
  return port === 22 ? host : `[${host}]:${port}`;
}

function entryMatches(hosts: string[], token: string): boolean {
  const plain: string[] = [];
  for (const h of hosts) {
    if (h.startsWith("|1|")) {
      const [, , salt, hash] = h.split("|");
      if (salt && hash && createHmac("sha1", Buffer.from(salt, "base64")).update(token).digest("base64") === hash) return true;
    } else plain.push(h);
  }
  return plain.length > 0 && hostMatches(plain, token);
}

/** the type written in a key blob (its first string: ssh-ed25519, ecdsa-sha2-nistp256, …) */
export function keyTypeOf(blob: Buffer): string {
  if (blob.length < 4) return "";
  const n = blob.readUInt32BE(0);
  return blob.subarray(4, 4 + n).toString("latin1");
}

export function fingerprint(blob: Buffer): string {
  return "SHA256:" + createHash("sha256").update(blob).digest("base64").replace(/=+$/, "");
}

/**
 * The key a host presented, against known_hosts. A revoked key is refused wherever its line is
 * (before or after a line that accepts it) and whatever host it names (audit-11-16 F6). Another
 * key of a known type: "changed"; a key of a type not known for the host: "unknown", asked as
 * OpenSSH asks.
 */
export function checkHostKey(entries: KnownEntry[], token: string, blob: Buffer): HostKeyVerdict {
  if (entries.some((e) => e.marker === "revoked" && e.key.equals(blob))) return "revoked";
  const type = keyTypeOf(blob);
  let sameType = false;
  for (const e of entries) {
    if (e.marker || !entryMatches(e.hosts, token)) continue;
    if (e.key.equals(blob)) return "ok";
    if (e.type === type) sameType = true;
  }
  return sameType ? "changed" : "unknown";
}

/** the key types known for a host: asked of the server first (else it offers another, unknown one) */
export function knownTypes(entries: KnownEntry[], token: string): string[] {
  const out: string[] = [];
  for (const e of entries) if (!e.marker && entryMatches(e.hosts, token) && !out.includes(e.type)) out.push(e.type);
  return out;
}

/** a line to add, its name hashed as Ubuntu's ssh does (HashKnownHosts yes) */
export function knownHostsLine(token: string, blob: Buffer, hashed = true): string {
  let name = token;
  if (hashed) {
    const salt = randomBytes(20);
    name = `|1|${salt.toString("base64")}|${createHmac("sha1", salt).update(token).digest("base64")}`;
  }
  return `${name} ${keyTypeOf(blob)} ${blob.toString("base64")}`;
}
