import { expect, it } from "vitest";
import { hello, request } from "./socks.js";

const b = (...x: (number | string)[]) => Buffer.concat(x.map((v) => (typeof v === "string" ? Buffer.from(v) : Buffer.from([v]))));

it("the first words of SOCKS5", () => {
  expect(hello(b(5)).is).toBe("more");
  expect(hello(b(5, 2, 0)).is).toBe("more");
  expect(hello(b(5, 2, 0, 2, 9))).toEqual({ is: "hello", reply: b(5, 0), rest: b(9) });
  // only with a password; no SOCKS at all (a web page's request)
  expect(hello(b(5, 1, 2))).toEqual({ is: "no", reply: b(5, 0xff) });
  expect(hello(b("GET / HTTP/1.1")).is).toBe("no");
});

it("where to connect: a name, IPv4, IPv6", () => {
  expect(request(b(5, 1, 0, 3, 4, "host", 0x1f, 0x90, "x"))).toEqual({ is: "connect", host: "host", port: 8080, rest: b("x") });
  expect(request(b(5, 1, 0, 1, 10, 0, 0, 7, 0, 80))).toMatchObject({ host: "10.0.0.7", port: 80 });
  expect(request(b(5, 1, 0, 4, ...Array(15).fill(0), 1, 0, 80))).toMatchObject({ host: "0:0:0:0:0:0:0:1", port: 80 });
  expect(request(b(5, 1, 0, 3, 4, "ho")).is).toBe("more");
  expect(request(b(5, 2, 0, 1, 10, 0, 0, 7, 0, 80))).toMatchObject({ is: "no", reply: b(5, 7, 0, 1, 0, 0, 0, 0, 0, 0) });
});
