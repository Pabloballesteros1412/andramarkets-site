import assert from "node:assert/strict";
import test from "node:test";
import { clean, km, letter, news } from "../mail.js";

const f = (o) => ({ user_id: "u1", place: "strait:32.437,30.593", name: "Suez Canal", lon: 32.437, lat: 30.593, lang: "es", ...o });
const data = clean({
  events: [{ id: "q:a", k: "quake", n: "M6.2", m: 6.2, p: [33, 31], r: 200 }, { id: "q:far", k: "quake", m: 7, p: [140, 36], r: 300 }, { id: "bad id", k: "quake", m: 7, p: [33, 31], r: 200 }, { id: "e:1", k: "storm", n: "Storm <b>X", p: [32, 30], r: 300 }],
  straits: [{ id: "fall:suez:1", day: "2026-12-14", p: [32.4369, 30.5933], now: 30.4, before: 41 }, { id: "x", day: "soon", p: [0, 0], now: 1, before: 1 }],
});
test("only what is well formed is kept", () => { assert.equal(data.events.length, 3); assert.equal(data.straits.length, 1); });
test("distance", () => assert.ok(Math.abs(km([0, 0], [0, 1]) - 111.2) < .3));
test("near things only, once", () => {
  const n = news([f(), f({ user_id: "u2", place: "port:4.000,51.900", name: "Rotterdam", lon: 4, lat: 51.9 })], data, new Set(["u1 strait:32.437,30.593 e:1"]));
  assert.deepEqual([...n.keys()], ["u1"]);
  assert.deepEqual(n.get("u1").map((i) => i.event), ["q:a", "fall:suez:1"]);
  assert.match(n.get("u1")[1].text, /30,4 barcos al día en la semana hasta el 14 de diciembre, frente a 41,0 la semana anterior \(−26\u00a0%\)/);
});
test("the letter escapes names and carries the way out, in every language", () => {
  for (const lang of ["en", "es", "pt", "fr", "de", "xx"]) {
    const items = news([f({ lang, name: "A & <i>B" })], data, new Set()).get("u1"), m = letter(items, "https://andramarkets.com/market-map/#stop=k", "https://andramarkets.com");
    assert.ok(!/<i>B|<b>X/.test(m.html) && m.html.includes("#stop=k") && m.text.includes("#stop=k") && !/undefined|NaN/.test(m.html + m.subject + m.text), lang);
  }
});
