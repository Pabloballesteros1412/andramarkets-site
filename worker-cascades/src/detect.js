/* Cascade detection, kept apart from the Worker so it can be tested on its own.

   A cascade starts when one side's closures reach `start` dollars (START unless the Recorder is given
   another) inside any 30 seconds, and ends once that side has stayed under `quiet` dollars a 30 seconds
   for a whole minute. Its record keeps the
   two minutes before it and 30 seconds after: Bitcoin's mark price a second, and the closures (the
   largest MAX_EVENTS if there are more). Times are milliseconds since 1970. */
export const START = 4e6, QUIET = 1e6, WIN = 30000, BEFORE = 120000, AFTER = 30000, CALM = 60000, MAX_EVENTS = 1500;
const KEEP = 15 * 60000; // what the recorder holds in memory

export class Recorder {
  constructor(onCascade, opt) { opt = opt || {}; this.start = opt.start || START; this.quiet = opt.quiet || QUIET; this.src = opt.src || ""; this.onCascade = onCascade; this.px = []; this.ev = []; this.active = null; }

  price(t, p) {
    if (!(p > 0)) return;
    this.px.push([t, p]);
    this.tick(t);
  }

  liquidation(t, side, v, c, at) {
    if (!(v > 0) || (side !== "L" && side !== "S")) return;
    this.ev.push([t, side, Math.round(v), c, at]);
    this.tick(t);
  }

  sum(side, t) {
    let s = 0;
    for (let i = this.ev.length - 1; i >= 0 && this.ev[i][0] > t - WIN; i--) if (this.ev[i][1] === side && this.ev[i][0] <= t) s += this.ev[i][2];
    return s;
  }

  tick(t) {
    // forget what no record can need
    const cut = t - Math.max(KEEP, this.active ? t - this.active.start + BEFORE + WIN : 0);
    while (this.px.length && this.px[0][0] < cut) this.px.shift();
    while (this.ev.length && this.ev[0][0] < cut) this.ev.shift();
    if (!this.active) {
      for (const side of ["L", "S"]) {
        if (this.sum(side, t) >= this.start) {
          const first = this.ev.find((e) => e[1] === side && e[0] > t - WIN);
          this.active = { side, start: first ? first[0] : t - WIN, calmSince: null, peak: 0 };
          break;
        }
      }
      if (!this.active) return;
    }
    const a = this.active, s = this.sum(a.side, t);
    a.peak = Math.max(a.peak, s);
    if (s >= this.quiet) { a.calmSince = null; a.last = t; return; }
    if (a.calmSince == null) a.calmSince = t;
    if (t - a.calmSince >= CALM) this.close(t);
  }

  close(t) {
    const a = this.active; this.active = null;
    const end = a.last || a.calmSince, from = a.start - BEFORE, to = Math.min(t, end + AFTER);
    let ev = this.ev.filter((e) => e[0] >= from && e[0] <= to);
    if (ev.length > MAX_EVENTS) { const keep = new Set(ev.slice().sort((x, y) => y[2] - x[2]).slice(0, MAX_EVENTS)); ev = ev.filter((e) => keep.has(e)); }
    const px = this.px.filter((q) => q[0] >= from && q[0] <= to);
    const during = ev.filter((e) => e[0] >= a.start && e[0] <= end);
    const total = during.filter((e) => e[1] === a.side).reduce((s, e) => s + e[2], 0);
    const other = during.filter((e) => e[1] !== a.side).reduce((s, e) => s + e[2], 0);
    const largest = during.reduce((m, e) => (!m || e[2] > m[2] ? e : m), null);
    const p0 = px.find((q) => q[0] >= a.start), p1 = [...px].reverse().find((q) => q[0] <= end);
    const summary = {
      id: String(a.start), side: a.side, start: a.start, end, total, other, count: during.length,
      peak30: a.peak, largest: largest ? { v: largest[2], c: largest[3], side: largest[1] } : null,
      btc: p0 && p1 ? [p0[1], p1[1]] : null,
    };
    if (this.src) summary.src = this.src;
    this.onCascade(summary, { ...summary, from, to, px, ev });
  }
}
