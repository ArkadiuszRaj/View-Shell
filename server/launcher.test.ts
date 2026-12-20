import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LAUNCHER_CHECK_MS, watchLauncher } from "./launcher.js";

describe("watchLauncher", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("stops once the macOS launcher is gone, once", () => {
    const stop = vi.fn();
    let up = true;
    const alive = vi.fn(() => up);
    expect(watchLauncher(stop, { env: { VIEW_LAUNCHER_PID: "4321" }, platform: "darwin", alive })).toBeDefined();
    vi.advanceTimersByTime(LAUNCHER_CHECK_MS * 3);
    expect(alive).toHaveBeenCalledWith(4321);
    expect(stop).not.toHaveBeenCalled();
    up = false;
    vi.advanceTimersByTime(LAUNCHER_CHECK_MS);
    expect(stop).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(LAUNCHER_CHECK_MS * 5);
    expect(stop).toHaveBeenCalledOnce();
  });

  it("does nothing without the launcher or on another system (Windows: its job object)", () => {
    const alive = vi.fn(() => false);
    for (const [env, platform] of [
      [{}, "darwin"],
      [{ VIEW_LAUNCHER_PID: "" }, "darwin"],
      [{ VIEW_LAUNCHER_PID: "1" }, "darwin"],
      [{ VIEW_LAUNCHER_PID: "x" }, "darwin"],
      [{ VIEW_LAUNCHER_PID: "4321" }, "win32"],
      [{ VIEW_LAUNCHER_PID: "4321" }, "linux"],
    ] as const) {
      const stop = vi.fn();
      expect(watchLauncher(stop, { env, platform, alive })).toBeUndefined();
      vi.advanceTimersByTime(LAUNCHER_CHECK_MS * 2);
      expect(stop).not.toHaveBeenCalled();
    }
    expect(alive).not.toHaveBeenCalled();
  });

  it("looks for the process itself by default: this one is there", () => {
    const stop = vi.fn();
    watchLauncher(stop, { env: { VIEW_LAUNCHER_PID: String(process.pid) }, platform: "darwin" });
    vi.advanceTimersByTime(LAUNCHER_CHECK_MS * 2);
    expect(stop).not.toHaveBeenCalled();
  });
});
