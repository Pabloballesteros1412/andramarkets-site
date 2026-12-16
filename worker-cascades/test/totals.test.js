import { test } from "node:test";
import assert from "node:assert/strict";
import { Totals, BUCKET, TOP } from "../src/totals.js";

const H = 3600000, T = 1800000000000;

test("closures are summed by coin and side over each stretch", () => {
  const t = new Totals();
  t.add(T - 23 * H, "L", 1000, "BTC", 45000);
  t.add(T - 5 * H, "S", 400, "ETH", 3000);
  t.add(T - 30 * 60000, "L", 250.4, "BTC", 45100);
  t.add(T - 60000, "S", 90, "SOL", 150);
  const v = t.view(T);
  assert.deepEqual(v.hours[1].coins, [["BTC", 250, 0], ["SOL", 0, 90]]);
  assert.equal(v.hours[1].long, 250); assert.equal(v.hours[1].short, 90);
  assert.deepEqual(v.hours[4].coins, v.hours[1].coins);
  assert.deepEqual(v.hours[12].coins, [["ETH", 0, 400], ["BTC", 250, 0], ["SOL", 0, 90]]);
  assert.deepEqual(v.hours[24].coins[0], ["BTC", 1250, 0]);
  assert.deepEqual(v.hours[24].big, [1000, "BTC", "L", 45000, T - 23 * H]);
  assert.equal(v.since, T - 23 * H); assert.equal(v.src, "OKX");
});

test("what is not a closure is not counted", () => {
  const t = new Totals();
  t.add(T, "X", 100, "BTC", 1); t.add(T, "L", 0, "BTC", 1); t.add(T, "L", NaN, "BTC", 1);
  assert.deepEqual(t.view(T).hours[24].coins, []);
  assert.equal(t.view(T).hours[24].big, null); assert.equal(t.view(T).since, null);
});

test("only the changed buckets are stored, and a day old ones are forgotten", () => {
  const t = new Totals();
  t.add(T - 25 * H, "L", 10, "BTC", 1); t.add(T, "S", 20, "ETH", 1);
  const f = t.flush(T);
  assert.deepEqual(Object.keys(f.put).map(Number), [Math.floor(T / BUCKET) * BUCKET]);
  assert.deepEqual(f.drop, [Math.floor((T - 25 * H) / BUCKET) * BUCKET]);
  assert.deepEqual(t.flush(T), { put: {}, drop: [] });
  assert.deepEqual(t.view(T).hours[24].coins, [["ETH", 0, 20]]);
});

test("the sums come back from storage", () => {
  const a = new Totals(); a.add(T, "L", 500, "BTC", 45000);
  const b = new Totals(); b.load(Object.entries(a.flush(T).put), T - H);
  b.add(T + 1000, "L", 100, "BTC", 45000);
  assert.deepEqual(b.view(T + 2000).hours[1].coins, [["BTC", 600, 0]]);
  assert.equal(b.view(T + 2000).since, T - H);
});

test("past the largest coins the rest come as one sum", () => {
  const t = new Totals();
  for (let i = 0; i < TOP + 5; i++) t.add(T, "L", 1000 - i, "C" + i, 1);
  const v = t.view(T).hours[1];
  assert.equal(v.coins.length, TOP);
  assert.deepEqual(v.rest, [5000 - (40 + 41 + 42 + 43 + 44), 0]);
  assert.equal(v.long, v.coins.reduce((s, c) => s + c[1], 0) + v.rest[0]);
});
