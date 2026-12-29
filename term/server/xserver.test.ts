import net from "node:net";
import { Duplex, PassThrough } from "node:stream";
import { describe, expect, it } from "vitest";
import { authFile, carryX11, cookiesOf, placeOf, readSetup, writeSetup } from "./xserver.js";

const FAKE = "00112233445566778899aabbccddeeff";
const REAL = "ffeeddccbbaa99887766554433221100";

describe("the X server of this computer", () => {
  it("DISPLAY: a number, an address, the socket of XQuartz", () => {
    expect(placeOf("/private/tmp/com.apple.launchd.x1/org.xquartz:0")?.at).toEqual({ path: "/private/tmp/com.apple.launchd.x1/org.xquartz:0" });
    expect(placeOf("localhost:10.0")?.at).toEqual({ host: "localhost", port: 6010 });
    if (process.platform !== "win32") expect(placeOf(":1.0")?.at).toEqual({ path: "/tmp/.X11-unix/X1" });
    for (const none of [undefined, "", "x"]) expect(placeOf(none)).toBeNull();
  });
  it("the first packet read and written, in both orders of bytes, in pieces", () => {
    for (const little of [true, false]) {
      const b = Buffer.concat([writeSetup(little, FAKE), Buffer.from("more")]);
      for (let i = 0; i < b.length - 4; i++) expect(readSetup(b.subarray(0, i))).toBeNull();
      expect(readSetup(b)).toEqual({ little, name: "MIT-MAGIC-COOKIE-1", data: Buffer.from(FAKE, "hex"), rest: Buffer.from("more") });
      expect(readSetup(writeSetup(little))).toMatchObject({ name: "", data: Buffer.alloc(0) });
    }
    expect(() => readSetup(Buffer.from("GET / HTTP/1.1"))).toThrow();
  });
  it("the cookies: those of the display first", () => {
    const list = `mac.local:1  MIT-MAGIC-COOKIE-1  ${FAKE}\nmac/unix:0  MIT-MAGIC-COOKIE-1  ${REAL}\nx:0  XDM-AUTHORIZATION-1  aa\n`;
    expect(cookiesOf(list, ":0.0")).toEqual([REAL, FAKE]);
    expect(authFile(2, FAKE).toString("latin1")).toBe(`\xff\xff\0\0\0\x012\0\x12MIT-MAGIC-COOKIE-1\0\x10${Buffer.from(FAKE, "hex").toString("latin1")}`);
  });
  const between = async (shown: string) => {
    const heard: Buffer[] = [];
    let asked = 0;
    const server = net.createServer((c) => c.on("data", (b) => (heard.push(b), c.write("answer")))).listen(0, "127.0.0.1");
    await new Promise((r) => server.once("listening", r));
    const [there, back] = [new PassThrough(), new PassThrough()];
    const ch = Duplex.from({ readable: there, writable: back });
    ch.on("error", () => {});
    const to = async (little: boolean) => {
      asked++;
      const s = net.connect((server.address() as net.AddressInfo).port, "127.0.0.1");
      s.write(writeSetup(little, REAL));
      return s;
    };
    const done = carryX11(ch, FAKE, to);
    there.write(Buffer.concat([writeSetup(true, shown), Buffer.from("draw")]));
    await done;
    await new Promise((r) => setTimeout(r, 100));
    const said = back.read() as Buffer | null;
    ch.destroy();
    server.close();
    return { asked, heard: Buffer.concat(heard), said: said?.toString() };
  };
  it("a program with the cookie of the connection is let in with the true one", async () => {
    const x = await between(FAKE);
    expect(readSetup(x.heard)).toMatchObject({ data: Buffer.from(REAL, "hex"), rest: Buffer.from("draw") });
    expect(x.said).toContain("answer");
  });
  it("a program without it never comes to the X server", async () => {
    expect((await between(REAL)).asked).toBe(0);
  });
});
