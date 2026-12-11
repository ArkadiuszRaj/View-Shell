import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { awakeTimeout } from "./awake.js";

describe("awakeTimeout", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("ends after the time awake", () => {
    const fn = vi.fn();
    awakeTimeout(fn, 15_000);
    vi.advanceTimersByTime(14_000);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2_000);
    expect(fn).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(60_000);
    expect(fn).toHaveBeenCalledOnce();
  });

  it("leaves the time asleep out and gives the woken pages two minutes", () => {
    const fn = vi.fn();
    awakeTimeout(fn, 15_000);
    vi.advanceTimersByTime(5_000);
    // asleep for an hour: the clock jumps, the timers did not run
    vi.setSystemTime(Date.now() + 3_600_000);
    vi.advanceTimersByTime(1_000);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100_000);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(25_000);
    expect(fn).toHaveBeenCalledOnce();
  });

  it("is cleared by clearTimeout", () => {
    const fn = vi.fn();
    const t = awakeTimeout(fn, 15_000);
    clearTimeout(t);
    vi.advanceTimersByTime(60_000);
    expect(fn).not.toHaveBeenCalled();
  });
});
