// A connection over SSH after a sleep of the computer: asked before its next use, dropped and
// made again when it does not answer, kept when it does.
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SshManager } from "./ssh";

type Fake = { on: () => void; destroy: ReturnType<typeof vi.fn>; exec: (cmd: string, cb: (err: Error | undefined, ch: { close(): void }) => void) => void; sftp: (cb: (err: Error | undefined, s: unknown) => void) => void };
const fake = (answers: boolean): Fake => ({
  on: () => {},
  destroy: vi.fn(),
  exec: (_cmd, cb) => { if (answers) cb(undefined, { close() {} }); },
  sftp: (cb) => cb(undefined, { realpath: (_p: string, done: (e: Error | undefined, p: string) => void) => done(undefined, "/home/dev") }),
});

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("a sleep of the computer marks the connections open; a dead one is dropped and connected again", async () => {
  const manager = new SshManager();
  const conn = manager.get("bench");
  const dead = fake(false);
  conn.client = dead as never;
  await vi.advanceTimersByTimeAsync(3000);
  expect(conn.suspect).toBe(false);
  vi.setSystemTime(Date.now() + 3_600_000); // an hour asleep
  await vi.advanceTimersByTimeAsync(1000);
  expect(conn.suspect).toBe(true);
  const fresh = fake(true);
  const open = vi.spyOn(manager, "open").mockResolvedValue(fresh as never);
  const ready = conn.ensure();
  await vi.advanceTimersByTimeAsync(5000);
  await ready;
  expect(dead.destroy).toHaveBeenCalled();
  expect(open).toHaveBeenCalledWith("bench");
  expect(conn.client).toBe(fresh);
  expect(conn.suspect).toBe(false);
});

it("a connection that answers after the sleep is kept", async () => {
  const manager = new SshManager();
  const conn = manager.get("bench");
  const live = fake(true);
  conn.client = live as never;
  conn.suspect = true;
  const open = vi.spyOn(manager, "open");
  await conn.ensure();
  expect(conn.client).toBe(live);
  expect(live.destroy).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  expect(conn.suspect).toBe(false);
});
