// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// What a program says to a SOCKS5 proxy (ssh -D; RFC 1928): only CONNECT, without a password, for
// a proxy that listens on the loopback. The bytes in, what to answer and where to connect out.

export type Step =
  /** more bytes are needed */
  | { is: "more" }
  /** the first words answered; the rest is the request */
  | { is: "hello"; reply: Buffer; rest: Buffer }
  | { is: "connect"; host: string; port: number; rest: Buffer }
  /** answered so, then closed */
  | { is: "no"; reply: Buffer };

const no = (code: number): Step => ({ is: "no", reply: reply(code) });
/** the answer to a request; 0: connected */
export const reply = (code: number): Buffer => Buffer.from([5, code, 0, 1, 0, 0, 0, 0, 0, 0]);

export function hello(b: Buffer): Step {
  if (b.length && b[0] !== 5) return { is: "no", reply: Buffer.alloc(0) };
  if (b.length < 2 || b.length < 2 + b[1]) return { is: "more" };
  // 0: no password
  return b.subarray(2, 2 + b[1]).includes(0) ? { is: "hello", reply: Buffer.from([5, 0]), rest: b.subarray(2 + b[1]) } : { is: "no", reply: Buffer.from([5, 0xff]) };
}

export function request(b: Buffer): Step {
  if (b.length && b[0] !== 5) return no(1);
  if (b.length < 5) return { is: "more" };
  if (b[1] !== 1) return no(7);
  const size = b[3] === 1 ? 4 : b[3] === 4 ? 16 : b[3] === 3 ? b[4] : 0;
  if (!size) return no(8);
  const from = b[3] === 3 ? 5 : 4;
  if (b.length < from + size + 2) return { is: "more" };
  const a = b.subarray(from, from + size);
  const host = b[3] === 1 ? a.join(".") : b[3] === 3 ? a.toString("latin1") : Array.from({ length: 8 }, (_, i) => a.readUInt16BE(i * 2).toString(16)).join(":");
  return { is: "connect", host, port: b.readUInt16BE(from + size), rest: b.subarray(from + size + 2) };
}
