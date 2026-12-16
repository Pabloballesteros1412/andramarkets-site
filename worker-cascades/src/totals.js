/* The sums behind Crypto, Liquidations' heat map ("By coin, on OKX"; owner-approved sketch, 16 Dec 2026).

   Every closure the listener hears is added to a five-minute bucket: for each coin the dollars of longs
   and of shorts closed, and the bucket's largest closure. A day of buckets is kept; view() sums them
   over the last 1, 4, 12 and 24 hours (the oldest bucket of each stretch counts whole, so a stretch
   may run up to five minutes long). Kept apart from the Worker so it can be tested on its own.
   Times are milliseconds since 1970. */
export const BUCKET = 300000, HOURS = [1, 4, 12, 24], TOP = 40, DAY = 86400000;

export class Totals {
  constructor() { this.b = new Map(); this.dirty = new Set(); this.since = 0; }

  // what storage kept: [bucket's start, { c: { BTC: [longs, shorts] }, big: [dollars, coin, side, price, time] }]
  load(entries, since) {
    for (const [k, v] of entries) if (v && v.c) this.b.set(+k, v);
    if (since > 0) this.since = since;
  }

  add(t, side, v, c, at) {
    if (!(v > 0) || (side !== "L" && side !== "S")) return;
    const k = Math.floor(t / BUCKET) * BUCKET;
    let b = this.b.get(k);
    if (!b) { b = { c: {}, big: null }; this.b.set(k, b); }
    const row = b.c[c] || (b.c[c] = [0, 0]);
    row[side === "L" ? 0 : 1] += Math.round(v);
    if (!b.big || v > b.big[0]) b.big = [Math.round(v), c, side, at, t];
    this.dirty.add(k);
    if (!this.since) this.since = t;
  }

  // the buckets changed since the last call, to store; and the ones older than a day, to forget
  flush(t) {
    const put = {}, drop = [];
    for (const k of this.b.keys()) if (k + BUCKET <= t - DAY) { this.b.delete(k); drop.push(k); }
    for (const k of this.dirty) if (this.b.has(k)) put[k] = this.b.get(k);
    this.dirty.clear();
    return { put, drop };
  }

  view(t) {
    const hours = {};
    for (const h of HOURS) {
      const from = t - h * 3600000, sum = {}; let big = null;
      for (const [k, b] of this.b) {
        if (k + BUCKET <= from || k > t) continue;
        for (const c in b.c) { const s = sum[c] || (sum[c] = [0, 0]); s[0] += b.c[c][0]; s[1] += b.c[c][1]; }
        if (b.big && (!big || b.big[0] > big[0])) big = b.big;
      }
      const all = Object.keys(sum).map((c) => [c, sum[c][0], sum[c][1]]).sort((x, y) => y[1] + y[2] - x[1] - x[2]);
      const coins = all.slice(0, TOP), rest = all.slice(TOP).reduce((r, x) => [r[0] + x[1], r[1] + x[2]], [0, 0]);
      hours[h] = { long: all.reduce((s, x) => s + x[1], 0), short: all.reduce((s, x) => s + x[2], 0), coins, rest, big };
    }
    return { src: "OKX", at: t, since: this.since || null, hours };
  }
}
