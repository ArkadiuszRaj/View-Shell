// Copyright (c) 2026 Arkadiusz Raj, hijax_pl
// The gestures of a canvas (docs/manifest-interfejsu.md, chapter 11; `usePointerGestures` of
// chapter 14), from CAD View's, Photo View's and CIQ View's: pointer events (not mouse events)
// on one element with `touch-action: none`. Two fingers move and pinch whatever the tool, and
// what the first finger began is stopped (`onPinchStart`: the tool drops its move without its
// effect; the pinch's events do not reach the canvas's own handlers); a finger held still 500 ms
// (the right click: a menu, the end of a measurement); a tap and a double tap (a double click is
// the same); one pointer dragging (the hand tool); a quick sideways swipe (the next photo); the
// wheel (and a touchpad's pinch, which comes as the wheel with Ctrl, or as Safari's gesture
// events; with `onScroll` a touchpad's two fingers pan, WheelSort). The canvas keeps its own
// handlers for one finger and for the mouse; the hook listens before them (the capture phase).

import { useEffect, useRef } from "react";

export const HOLD_MS = 500;
export const DOUBLE_MS = 350;
/** a pointer that moved less than this is still (a tap, a hold) */
export const SLOP = 8;
/** a swipe: this far sideways, twice as far as up or down, within SWIPE_MS */
export const SWIPE_PX = 60;
export const SWIPE_MS = 400;

export interface GestureHandlers<E = PointerEvent> {
  /** a second finger came: what the first one began is to stop, without its effect */
  onPinchStart?: () => void;
  /** two fingers: scaled by `k` since the last call about (x, y), its middle moved by (dx, dy); the element's pixels */
  onPinch?: (k: number, x: number, y: number, dx: number, dy: number) => void;
  /** the last finger of a pinch lifted */
  onPinchEnd?: () => void;
  /** a finger (or a pen) held still: as a right click there */
  onHold?: (x: number, y: number, e: E) => void;
  /** a tap or a click that did not move */
  onTap?: (x: number, y: number, e: E) => void;
  /** a second tap (or click) soon after the first and near it */
  onDoubleTap?: (x: number, y: number, e: E) => void;
  /** one pointer moved by (dx, dy) since the last call (only while `drag()` says so) */
  onDrag?: (dx: number, dy: number, e: E) => void;
  /** the drag ended: its whole way and how long it took */
  onDragEnd?: (dx: number, dy: number, ms: number, e: E) => void;
  /** a finger swept quickly sideways */
  onSwipe?: (dir: "left" | "right", e: E) => void;
  /**
   * the wheel, at (x, y) in the element (the page does not scroll); with an `onScroll`, only
   * what zooms: a mouse's wheel, Ctrl or ⌘ with the wheel, a touchpad's pinch
   */
  onWheel?: (e: WheelEvent, x: number, y: number) => void;
  /**
   * a touchpad's two fingers moved together (by dx, dy pixels, as the page would scroll):
   * the view to pan, not to zoom (`WheelSort`); without it every wheel goes to `onWheel`
   */
  onScroll?: (dx: number, dy: number, e: WheelEvent) => void;
}

/** wheel events closer than this are one movement (a mouse's turn, a touchpad's stroke) */
export const WHEEL_GAP_MS = 200;
/** a first step this big, straight up or down, is a mouse's notch (a touchpad's begins small) */
export const NOTCH_PX = 50;

/**
 * A touchpad's scroll told from a mouse's wheel and a pinch. A pinch comes as the wheel with
 * Ctrl (Chrome, Edge, Firefox; Ctrl or ⌘ with a mouse's wheel zooms too): zoom. A mouse's
 * wheel steps by lines (Firefox) or by a notch of 50 px and more, straight up or down: zoom.
 * A touchpad's two fingers begin with small steps, often sideways too: pan. A movement keeps
 * what its first event was (a fast stroke grows big steps, a turned wheel stays a wheel).
 */
export class WheelSort {
  private last = -Infinity;
  private kind: "zoom" | "pan" = "zoom";

  of(e: Pick<WheelEvent, "ctrlKey" | "metaKey" | "deltaMode" | "deltaX" | "deltaY" | "timeStamp">): "zoom" | "pan" {
    const going = e.timeStamp - this.last < WHEEL_GAP_MS;
    this.last = e.timeStamp;
    if (e.ctrlKey || e.metaKey) return (this.kind = "zoom");
    if (going) return this.kind;
    return (this.kind = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= NOTCH_PX) ? "zoom" : "pan");
  }
}

/** a wheel's step in pixels (Firefox steps by lines or pages) */
export function wheelPixels(e: Pick<WheelEvent, "deltaMode" | "deltaX" | "deltaY">, page = 800): [number, number] {
  const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? page : 1;
  return [e.deltaX * k, e.deltaY * k];
}

export interface GestureOptions {
  /** the mouse taps, double-clicks and drags here too (default true; false: fingers and pens only) */
  mouse?: boolean;
  /** whether one pointer drags now (the hand tool); default: whenever there is an `onDrag` */
  drag?: () => boolean;
  /**
   * the browser's `dblclick` after a finger's (or a pen's) double tap goes on to the element's
   * own handlers too (default false: with an `onDoubleTap` it is stopped, the double tap was the
   * gesture's; a mouse's double click is never stopped)
   */
  keepDoubleClick?: boolean;
}

/** a pointer as the gestures see it: its id, kind, place in the element and time (ms) */
export interface GesturePointer {
  id: number;
  type: string;
  x: number;
  y: number;
  t: number;
  /** the mouse's button (0: the main one) */
  button?: number;
}

interface Track {
  x: number;
  y: number;
  x0: number;
  y0: number;
  t0: number;
  type: string;
  moved: boolean;
}

/**
 * The gestures without the page: fed with pointers, it calls the handlers. Each of down, move
 * and up says whether the event is the gesture's (a pinch's, the lift of a held finger): then it
 * goes no further, to the tool.
 */
export class GestureCore<E = PointerEvent> {
  private pts = new Map<number, Track>();
  private pinch: { d: number; x: number; y: number } | null = null;
  /** a pinch or a hold took this touch: nothing more of it until every finger is up */
  private spoiled: "pinch" | "hold" | null = null;
  private lastTap: { x: number; y: number; t: number } | null = null;
  private hold: ReturnType<typeof setTimeout> | null = null;
  /** the kind of the last pointer that went down (on the element or a button in it) */
  private lastType: string | null = null;

  constructor(
    private h: () => GestureHandlers<E>,
    private o: () => GestureOptions = () => ({}),
  ) {}

  /** two fingers on the element (or what is left of them): the tool keeps out */
  get pinching(): boolean {
    return this.spoiled === "pinch";
  }

  /** a hold timer runs or a hold happened: the browser's own menu is not to come */
  get holding(): boolean {
    return this.hold !== null || this.spoiled === "hold";
  }

  /** a pointer went down anywhere in the element, a button of it too (for `ownsDoubleClick`) */
  saw(type: string): void {
    this.lastType = type;
  }

  /**
   * Whether a `dblclick` now is the browser's echo of a finger's or a pen's double tap, which
   * `onDoubleTap` has (so it is to stop): the last pointer down was no mouse, there is an
   * `onDoubleTap`, and not `keepDoubleClick`. A mouse's double click is the element's.
   */
  ownsDoubleClick(): boolean {
    return this.lastType !== null && this.lastType !== "mouse" && !!this.h().onDoubleTap && !this.o().keepDoubleClick;
  }

  private clearHold() {
    if (this.hold !== null) clearTimeout(this.hold);
    this.hold = null;
  }

  private two() {
    const [a, b] = [...this.pts.values()];
    return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  private dragging(): boolean {
    const o = this.o();
    return o.drag ? o.drag() : !!this.h().onDrag;
  }

  down(p: GesturePointer, e: E): boolean {
    this.lastType = p.type;
    if (p.type === "mouse" && ((p.button ?? 0) !== 0 || this.o().mouse === false)) return false;
    this.pts.set(p.id, { x: p.x, y: p.y, x0: p.x, y0: p.y, t0: p.t, type: p.type, moved: false });
    if (this.pts.size === 1) {
      this.spoiled = null;
      this.clearHold();
      if (p.type !== "mouse" && this.h().onHold)
        this.hold = setTimeout(() => {
          this.hold = null;
          const q = this.pts.get(p.id);
          if (!q || q.moved || this.pts.size !== 1) return;
          this.spoiled = "hold";
          this.h().onHold?.(q.x, q.y, e);
        }, HOLD_MS);
      return false;
    }
    this.clearHold();
    if (this.pts.size === 2 && this.spoiled !== "pinch") {
      this.spoiled = "pinch";
      this.pinch = this.two();
      this.lastTap = null;
      this.h().onPinchStart?.();
    }
    return true;
  }

  move(p: GesturePointer, e: E): boolean {
    const q = this.pts.get(p.id);
    if (!q) return false;
    const dx = p.x - q.x;
    const dy = p.y - q.y;
    q.x = p.x;
    q.y = p.y;
    if (!q.moved && Math.hypot(q.x - q.x0, q.y - q.y0) > SLOP) {
      q.moved = true;
      this.clearHold();
    }
    if (this.spoiled === "pinch") {
      if (this.pinch && this.pts.size >= 2) {
        const now = this.two();
        this.h().onPinch?.(now.d / this.pinch.d, now.x, now.y, now.x - this.pinch.x, now.y - this.pinch.y);
        this.pinch = now;
      }
      return true;
    }
    if (this.spoiled === "hold") return true;
    if (this.pts.size === 1 && q.moved && this.dragging()) this.h().onDrag?.(dx, dy, e);
    return false;
  }

  /** a pointer lifted (or taken by the browser: `cancelled`) */
  up(p: GesturePointer, e: E, cancelled = false): boolean {
    const q = this.pts.get(p.id);
    if (!q) return false;
    this.pts.delete(p.id);
    this.clearHold();
    const spoiled = this.spoiled;
    if (spoiled === "pinch") {
      // one finger left of two: no pinch any more, nor anything else until it lifts
      if (this.pts.size < 2) this.pinch = null;
      else if (this.pts.size === 2) this.pinch = this.two();
      if (this.pts.size === 0) this.h().onPinchEnd?.();
    }
    if (this.pts.size > 0) return spoiled !== null;
    this.spoiled = null;
    if (spoiled) return true;
    if (cancelled) return false;
    const x = p.x;
    const y = p.y;
    if (q.moved || Math.hypot(x - q.x0, y - q.y0) > SLOP) {
      this.lastTap = null;
      const dx = x - q.x0;
      const dy = y - q.y0;
      const ms = p.t - q.t0;
      if (this.dragging()) this.h().onDragEnd?.(dx, dy, ms, e);
      if (q.type !== "mouse" && Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy) && ms < SWIPE_MS) this.h().onSwipe?.(dx < 0 ? "left" : "right", e);
      return false;
    }
    const last = this.lastTap;
    if (last && p.t - last.t < DOUBLE_MS && Math.hypot(x - last.x, y - last.y) < 30) {
      this.lastTap = null;
      this.h().onDoubleTap?.(x, y, e);
    } else {
      this.lastTap = { x, y, t: p.t };
      this.h().onTap?.(x, y, e);
    }
    return false;
  }

  /** everything forgotten (the element went) */
  reset(): void {
    this.clearHold();
    this.pts.clear();
    this.pinch = null;
    this.spoiled = null;
    this.lastTap = null;
    this.lastType = null;
  }
}

/**
 * The gestures on `el` (from a callback ref: `const [el, setEl] = useState<HTMLElement | null>(null)`,
 * `<canvas ref={setEl}>`, so an element that comes later is found). The handlers are read at each
 * event (they may change every render). A press on a button, a link or a field inside the element
 * is left to it. The browser's `dblclick` after a finger's double tap is stopped when there is an
 * `onDoubleTap` (it had it already; `keepDoubleClick` to let it go on): with `mouse: false` the
 * element's `onDoubleClick` is the mouse's only.
 */
export function usePointerGestures(el: HTMLElement | null, handlers: GestureHandlers<PointerEvent>, opts: GestureOptions = {}): void {
  const h = useRef(handlers);
  h.current = handlers;
  const o = useRef(opts);
  o.current = opts;
  useEffect(() => {
    if (!el) return;
    if (!el.style.touchAction) el.style.touchAction = "none";
    const core = new GestureCore<PointerEvent>(
      () => h.current,
      () => o.current,
    );
    const at = (e: PointerEvent): GesturePointer => {
      const r = el.getBoundingClientRect();
      return { id: e.pointerId, type: e.pointerType, x: e.clientX - r.left, y: e.clientY - r.top, t: e.timeStamp, button: e.button };
    };
    const own = (e: PointerEvent, taken: boolean) => {
      if (!taken) return;
      e.stopPropagation();
      e.preventDefault();
    };
    const OWN = "button, a, input, select, textarea, [data-no-gestures]";
    const down = (e: PointerEvent) => {
      core.saw(e.pointerType);
      if ((e.target as Element | null)?.closest?.(OWN)) return;
      const taken = core.down(at(e), e);
      if (!taken && core.pinching === false && (o.current.drag ? o.current.drag() : !!h.current.onDrag))
        try {
          el.setPointerCapture(e.pointerId);
        } catch {
          // gone
        }
      own(e, taken);
    };
    const move = (e: PointerEvent) => own(e, core.move(at(e), e));
    const up = (e: PointerEvent) => own(e, core.up(at(e), e, e.type === "pointercancel"));
    const sort = new WheelSort();
    const wheel = (e: WheelEvent) => {
      const { onWheel, onScroll } = h.current;
      if (!onWheel && !onScroll) return;
      e.preventDefault();
      if (onScroll && sort.of(e) === "pan") {
        const [dx, dy] = wheelPixels(e, el.clientHeight);
        // Shift with a vertical stroke: sideways (as the page would)
        onScroll(e.shiftKey && !dx ? dy : dx, e.shiftKey && !dx ? 0 : dy, e);
        return;
      }
      if (!onWheel) return;
      const r = el.getBoundingClientRect();
      onWheel(e, e.clientX - r.left, e.clientY - r.top);
    };
    // Safari (the macOS application's WKWebView): a touchpad's pinch comes as its gesture
    // events, not as the wheel with Ctrl; the page would zoom itself
    type Pinch = UIEvent & { scale: number; clientX: number; clientY: number };
    let scale = 0;
    let mid: [number, number] = [0, 0];
    const gestureStart = (e: Event) => {
      e.preventDefault();
      if (!h.current.onPinch || core.pinching) return;
      const g = e as Pinch;
      const r = el.getBoundingClientRect();
      scale = g.scale || 1;
      mid = [g.clientX - r.left, g.clientY - r.top];
      h.current.onPinchStart?.();
    };
    const gestureChange = (e: Event) => {
      e.preventDefault();
      if (!scale || !h.current.onPinch) return;
      const g = e as Pinch;
      const r = el.getBoundingClientRect();
      const now: [number, number] = [g.clientX - r.left, g.clientY - r.top];
      h.current.onPinch(g.scale / scale, now[0], now[1], now[0] - mid[0], now[1] - mid[1]);
      scale = g.scale || scale;
      mid = now;
    };
    const gestureEnd = (e: Event) => {
      e.preventDefault();
      if (!scale) return;
      scale = 0;
      h.current.onPinchEnd?.();
    };
    // the browser's double click after a finger's double tap: onDoubleTap had it
    const dbl = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.(OWN) || !core.ownsDoubleClick()) return;
      e.stopPropagation();
      e.preventDefault();
    };
    // the long press of a finger is the gesture's, not the browser's menu
    const menu = (e: MouseEvent) => {
      if (core.holding || core.pinching) e.preventDefault();
    };
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointermove", move, true);
    el.addEventListener("pointerup", up, true);
    el.addEventListener("pointercancel", up, true);
    el.addEventListener("wheel", wheel, { passive: false });
    el.addEventListener("gesturestart", gestureStart);
    el.addEventListener("gesturechange", gestureChange);
    el.addEventListener("gestureend", gestureEnd);
    el.addEventListener("contextmenu", menu, true);
    el.addEventListener("dblclick", dbl, true);
    return () => {
      core.reset();
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointermove", move, true);
      el.removeEventListener("pointerup", up, true);
      el.removeEventListener("pointercancel", up, true);
      el.removeEventListener("wheel", wheel);
      el.removeEventListener("gesturestart", gestureStart);
      el.removeEventListener("gesturechange", gestureChange);
      el.removeEventListener("gestureend", gestureEnd);
      el.removeEventListener("contextmenu", menu, true);
      el.removeEventListener("dblclick", dbl, true);
    };
  }, [el]);
}
