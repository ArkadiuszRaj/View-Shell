import { expect, it } from "vitest";
import ssh2 from "./ssh2.js";

const key = ssh2.utils.generateKeyPairSync("ed25519").private;
for (const cipher of ["aes128-gcm@openssh.com", "chacha20-poly1305@openssh.com", "aes128-ctr"] as const)
  it(`a packet longer than 35000 bytes, as OpenSSH sends, is taken: ${cipher}`, async () => {
    const server = new ssh2.Server({ hostKeys: [key], algorithms: { cipher: [cipher] } }, (c) => {
      c.on("error", () => {});
      c.on("authentication", (a) => a.accept());
      c.on("session", (accept) =>
        accept().on("exec", (ok) => {
          const ch = ok();
          (ch as unknown as { outgoing: { packetSize: number } }).outgoing.packetSize = 200_000;
          ch.write(Buffer.alloc(150_000, "x"));
          ch.exit(0);
          ch.end();
        }),
      );
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const client = new ssh2.Client();
    try {
      const got = await new Promise<number[]>((resolve, reject) => {
        const sizes: number[] = [];
        client.on("error", reject);
        client.on("ready", () => client.exec("x", (e, ch) => (e ? reject(e) : ch.on("data", (d: Buffer) => sizes.push(d.length)).on("close", () => resolve(sizes)))));
        client.connect({ host: "127.0.0.1", port: (server.address() as { port: number }).port, username: "x", password: "x" });
      });
      expect(got.reduce((a, b) => a + b, 0)).toBe(150_000);
    } finally {
      client.end();
      server.close();
    }
  });
