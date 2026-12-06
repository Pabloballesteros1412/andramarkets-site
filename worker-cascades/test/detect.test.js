import { test } from "node:test";
import assert from "node:assert/strict";
import { Recorder, START } from "../src/detect.js";

function run(steps) {
  const got = []; const r = new Recorder((s, full) => got.push({ s, full }));
  let t = 1_800_000_000_000, p = 100000;
  for (const step of steps) {
    for (let i = 0; i < step.secs; i++) {
      t += 1000; p *= 1 + (step.drift || 0); r.price(t, p);
      for (let k = 0; k < (step.n || 0); k++) r.liquidation(t, step.side, step.v, "BTC", p);
    }
  }
  return { got, r };
}

test("quiet markets record nothing", () => {
  const { got, r } = run([{ secs: 600, n: 1, side: "L", v: 20000 }]);
  assert.equal(got.length, 0); assert.equal(r.active, null);
});

test("a run of longs is one cascade, closed after a calm minute", () => {
  const { got } = run([{ secs: 180 }, { secs: 60, n: 4, side: "L", v: 50000, drift: -0.0005 }, { secs: 150 }]);
  assert.equal(got.length, 1);
  const { s, full } = got[0];
  assert.equal(s.side, "L");
  assert.equal(s.total, 60 * 4 * 50000);
  assert.ok(s.peak30 >= START);
  assert.ok(s.btc[1] < s.btc[0], "the price fell through it");
  assert.ok(full.from <= s.start - 120000 + 1000 && full.px.length > 200);
  assert.ok(full.ev.every((e) => e[0] >= full.from && e[0] <= full.to));
});

test("shorts count on their own side", () => {
  const { got } = run([{ secs: 40, n: 3, side: "S", v: 60000 }, { secs: 100 }]);
  assert.equal(got.length, 1); assert.equal(got[0].s.side, "S");
});

test("a lull under a minute does not split a cascade", () => {
  const { got } = run([{ secs: 40, n: 4, side: "L", v: 50000 }, { secs: 40 }, { secs: 40, n: 4, side: "L", v: 50000 }, { secs: 120 }]);
  assert.equal(got.length, 1);
});

test("very busy cascades keep the largest closures", () => {
  const { got } = run([{ secs: 300, n: 8, side: "L", v: 5000 }, { secs: 20, n: 2, side: "L", v: 2e6 }, { secs: 120 }]);
  assert.equal(got.length, 1);
  assert.ok(got[0].full.ev.length <= 1500);
  assert.ok(got[0].full.ev.some((e) => e[2] === 2e6));
});
