// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The gestures without a page: two fingers pinch and stop the tool, a held finger, taps and
// double taps, a drag, a swipe.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GestureCore, type GestureHandlers, type GestureOptions, HOLD_MS, WHEEL_GAP_MS, WheelSort, wheelPixels } from "./gestures";

function setup(opts: GestureOptions = {}, more: Partial<GestureHandlers<string>> = {}) {
  const log: string[] = [];
  const h: GestureHandlers<string> = {
    onPinchStart: () => log.push("pinchStart"),
    onPinch: (k, x, y, dx, dy) => log.push(`pinch ${k.toFixed(2)} ${x},${y} ${dx},${dy}`),
    onPinchEnd: () => log.push("pinchEnd"),
    onHold: (x, y) => log.push(`hold ${x},${y}`),
    onTap: (x, y) => log.push(`tap ${x},${y}`),
    onDoubleTap: (x, y) => log.push(`double ${x},${y}`),
    ...more,
  };
  const g = new GestureCore<string>(
    () => h,
    () => opts,
  );
  let t = 0;
  const p = (id: number, x: number, y: number, type = "touch", dt = 10) => ({ id, type, x, y, t: (t += dt) });
  return { g, log, p };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("the gestures", () => {
  it("two fingers pinch and move, the tool told to stop, their events kept from it", () => {
    const { g, log, p } = setup();
    expect(g.down(p(1, 100, 100), "e")).toBe(false);
    expect(g.move(p(1, 120, 100), "e")).toBe(false);
    expect(g.down(p(2, 200, 100), "e")).toBe(true);
    expect(g.pinching).toBe(true);
    expect(g.move(p(2, 300, 100), "e")).toBe(true);
    expect(g.up(p(1, 120, 100), "e")).toBe(true);
    // the finger left of the pinch: nothing, until it lifts
    expect(g.move(p(2, 320, 100), "e")).toBe(true);
    expect(g.up(p(2, 320, 100), "e")).toBe(true);
    expect(log).toEqual(["pinchStart", "pinch 2.25 210,100 50,0", "pinchEnd"]);
    expect(g.pinching).toBe(false);
  });
  it("a finger held still is a hold, its lift not a tap; a moving one is not", () => {
    const { g, log, p } = setup();
    g.down(p(1, 50, 60), "e");
    vi.advanceTimersByTime(HOLD_MS + 10);
    expect(log).toEqual(["hold 50,60"]);
    expect(g.up(p(1, 50, 60), "e")).toBe(true);
    g.down(p(1, 50, 60), "e");
    g.move(p(1, 80, 60), "e");
    vi.advanceTimersByTime(HOLD_MS + 10);
    g.up(p(1, 80, 60), "e");
    expect(log).toEqual(["hold 50,60"]);
  });
  it("the mouse holds nothing (its right button is its menu)", () => {
    const { g, log, p } = setup();
    g.down(p(1, 5, 5, "mouse"), "e");
    vi.advanceTimersByTime(HOLD_MS + 10);
    expect(log).toEqual([]);
  });
  it("a second tap soon and near is a double tap; far or late two taps", () => {
    const { g, log, p } = setup();
    g.down(p(1, 10, 10), "e");
    g.up(p(1, 10, 10), "e");
    g.down(p(1, 14, 12), "e");
    g.up(p(1, 14, 12), "e");
    g.down(p(1, 200, 10), "e");
    g.up(p(1, 200, 10), "e");
    g.down(p(1, 200, 10, "touch", 1000), "e");
    g.up(p(1, 200, 10), "e");
    expect(log).toEqual(["tap 10,10", "double 14,12", "tap 200,10", "tap 200,10"]);
  });
  it("the mouse taps too, unless `mouse: false`", () => {
    const a = setup();
    a.g.down(a.p(1, 1, 1, "mouse"), "e");
    a.g.up(a.p(1, 1, 1, "mouse"), "e");
    expect(a.log).toEqual(["tap 1,1"]);
    const b = setup({ mouse: false });
    b.g.down(b.p(1, 1, 1, "mouse"), "e");
    b.g.up(b.p(1, 1, 1, "mouse"), "e");
    expect(b.log).toEqual([]);
  });
  it("the browser's double click after a finger's double tap is the gesture's; a mouse's is the element's", () => {
    const a = setup({ mouse: false });
    a.g.down(a.p(1, 10, 10), "e");
    a.g.up(a.p(1, 10, 10), "e");
    a.g.down(a.p(1, 10, 10), "e");
    a.g.up(a.p(1, 10, 10), "e");
    expect(a.log).toEqual(["tap 10,10", "double 10,10"]);
    expect(a.g.ownsDoubleClick()).toBe(true);
    // a pen too; the mouse next: its double click goes on
    a.g.down(a.p(2, 10, 10, "pen"), "e");
    expect(a.g.ownsDoubleClick()).toBe(true);
    a.g.down(a.p(3, 10, 10, "mouse"), "e");
    a.g.up(a.p(3, 10, 10, "mouse"), "e");
    expect(a.g.ownsDoubleClick()).toBe(false);
    // a press on a button in the element: seen all the same
    a.g.saw("touch");
    expect(a.g.ownsDoubleClick()).toBe(true);
    // without an onDoubleTap, or with keepDoubleClick, the double click is the element's
    const b = setup({ mouse: false }, { onDoubleTap: undefined });
    b.g.down(b.p(1, 10, 10), "e");
    expect(b.g.ownsDoubleClick()).toBe(false);
    const c = setup({ keepDoubleClick: true });
    c.g.down(c.p(1, 10, 10), "e");
    expect(c.g.ownsDoubleClick()).toBe(false);
  });
  it("one pointer drags while `drag()` says so; a quick sideways finger is a swipe", () => {
    const log: string[] = [];
    let hand = true;
    const { g, p } = setup({ drag: () => hand }, { onDrag: (dx, dy) => log.push(`drag ${dx},${dy}`), onDragEnd: (dx, dy) => log.push(`end ${dx},${dy}`), onSwipe: (d) => log.push(`swipe ${d}`) });
    g.down(p(1, 100, 100), "e");
    g.move(p(1, 110, 100), "e");
    g.move(p(1, 20, 105), "e");
    g.up(p(1, 20, 105), "e");
    expect(log).toEqual(["drag 10,0", "drag -90,5", "end -80,5", "swipe left"]);
    hand = false;
    log.length = 0;
    g.down(p(1, 100, 100), "e");
    g.move(p(1, 200, 100), "e");
    g.up(p(1, 200, 100), "e");
    expect(log).toEqual(["swipe right"]);
  });
});

describe("the wheel told from a touchpad", () => {
  const w = (t: number, deltaY: number, more: Partial<WheelEvent> = {}) => ({ ctrlKey: false, metaKey: false, deltaMode: 0, deltaX: 0, deltaY, timeStamp: t, ...more });

  it("a mouse's notch zooms, a touchpad's two fingers pan, a pinch (Ctrl) zooms", () => {
    const s = new WheelSort();
    expect(s.of(w(0, 100))).toBe("zoom");
    expect(s.of(w(1000, 3))).toBe("pan");
    expect(s.of(w(2000, 2, { deltaX: 1 }))).toBe("pan");
    expect(s.of(w(3000, 1.5, { ctrlKey: true }))).toBe("zoom");
    expect(s.of(w(4000, 3, { metaKey: true }))).toBe("zoom");
    // Firefox: lines
    expect(s.of(w(5000, 3, { deltaMode: 1 }))).toBe("zoom");
  });

  it("a movement keeps what it began as: a fast stroke stays a pan, a turned wheel a zoom", () => {
    const s = new WheelSort();
    expect(s.of(w(0, 4))).toBe("pan");
    expect(s.of(w(16, 120))).toBe("pan");
    expect(s.of(w(16 + WHEEL_GAP_MS + 1, 120))).toBe("zoom");
    expect(s.of(w(16 + WHEEL_GAP_MS + 20, 2))).toBe("zoom");
  });

  it("steps in pixels: lines and pages too", () => {
    expect(wheelPixels({ deltaMode: 0, deltaX: 2, deltaY: -5 })).toEqual([2, -5]);
    expect(wheelPixels({ deltaMode: 1, deltaX: 0, deltaY: 3 })).toEqual([0, 48]);
    expect(wheelPixels({ deltaMode: 2, deltaX: 0, deltaY: 1 }, 600)).toEqual([0, 600]);
  });
});
