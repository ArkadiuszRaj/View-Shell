// The time to the end of the server once no page is open, counted while the computer is awake.
// A sleep of the computer drops the connections of the pages (/api/alive) and, after it, the
// clock jumps by the time asleep: counted as such, the server would stop at the wake-up, before
// the pages reconnect, and leave them at "cannot connect". A gap between two ticks is a sleep:
// the count starts again from it, with SLEPT_MS at least, the time a woken browser may take.
// Shared by every View program (View-Shell server/).

const TICK_MS = 1000;
/** a gap longer than this between two ticks: the computer slept */
const GAP_MS = 10_000;
/** the time the pages have after a sleep */
const SLEPT_MS = 120_000;

/** as setTimeout(fn, ms), the time asleep left out; cleared by clearTimeout */
export function awakeTimeout(fn: () => void, ms: number): NodeJS.Timeout {
  let last = Date.now();
  let left = ms;
  const tick = setInterval(() => {
    const now = Date.now();
    const step = now - last;
    last = now;
    if (step < 0 || step > GAP_MS) left = Math.max(ms, SLEPT_MS);
    else left -= step;
    if (left <= 0) {
      clearInterval(tick);
      fn();
    }
  }, TICK_MS);
  return tick;
}
