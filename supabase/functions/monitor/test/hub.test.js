// node --test supabase/functions/monitor/test/hub.test.js
// The answers here are written by hand from SnapTrade's published schema; no real account is in them.
import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { account, brokers, rates, sign, whole } from "../hub.js";

const fx = { EUR: 1, USD: 1.25, GBP: 0.8 };
const at = { data_freshness: { as_of: "2026-12-21T21:00:00Z" } };
const pos = (instrument, o = {}) => ({ instrument: { symbol: "AAPL", raw_symbol: "AAPL", description: "Apple Inc.", currency: "USD", exchange: "XNAS", kind: "stock", ...instrument },
  units: "10", price: "200", cost_basis: "150", currency: "USD", ...o });
const read = (rows, cash = [{ currency: "USD", amount: "100" }]) => account({ results: rows, ...at }, { cash, ...at });

test("the signature is the documented one", async () => {
  const text = '{"content":{"substring":"AAPL"},"path":"/symbols","query":"clientId=YOUR_CLIENT_ID&timestamp=1715123456"}';
  assert.equal(await sign("/symbols", "clientId=YOUR_CLIENT_ID&timestamp=1715123456", { substring: "AAPL" }, "key"), createHmac("sha256", "key").update(text).digest("base64"));
  assert.equal(await sign("/a", "b=1", {}, "key"), createHmac("sha256", "key").update('{"content":null,"path":"/a","query":"b=1"}').digest("base64"));
  assert.equal(await sign("/a", "b=1", { z: 1, a: { d: true, c: "é" } }, "key"), createHmac("sha256", "key").update('{"content":{"a":{"c":"é","d":true},"z":1},"path":"/a","query":"b=1"}').digest("base64"));
});
test("the list leaves out what cannot be chosen", () => {
  const b = (slug, o = {}) => ({ slug, name: slug, display_name: slug, enabled: true, maintenance_mode: false, authorization_types: [{ type: "read", auth_type: "UNOFFICIAL_API" }], ...o });
  assert.deepEqual(brokers([b("XTB"), b("DEGIRO"), b("ALPACA-PAPER"), b("INTERACTIVE-BROKERS-FLEX"), b("OFF", { enabled: false }), b("DOWN", { maintenance_mode: true }), b("T", { authorization_types: [{ type: "trade", auth_type: "OAUTH" }] })]),
    [{ id: "DEGIRO", n: "DEGIRO", how: "password" }, { id: "XTB", n: "XTB", how: "password" }]);
  assert.deepEqual(brokers(null), []);
});
test("a share's value and cost are for the whole holding", () => {
  const p = read([pos({})]).pos[0];
  assert.deepEqual([p.a, p.v, p.c, p.q, p.x], ["STK", 2000, 1500, 10, "XNAS"]);
});
test("options use their multiplier, futures count nothing, a CFD its gain, a short is negative", () => {
  const r = read([pos({ kind: "option", multiplier: "100" }, { units: "-1", price: "4", cost_basis: "5" }), pos({ kind: "future", multiplier: "50" }), pos({ kind: "cfd" }), pos({}, { units: "-10" })]).pos;
  assert.deepEqual(r.map((p) => [p.v, p.c]), [[-400, -500], [0, null], [500, null], [-2000, -1500]]);
});
test("what counts as cash is not counted twice", () => {
  const fund = pos({ kind: "mutualfund" }, { units: "50", price: "1", cash_equivalent: true });
  assert.equal(read([fund]).pos.length, 0);
  assert.equal(read([fund], [{ currency: "USD", amount: "10" }]).pos.length, 1);
});
test("an account with no cash reported is not read", () => {
  assert.equal(account({ results: [] }, { cash: null }), null);
  assert.equal(account(null, { cash: [] }), null);
});
test("rates", () => {
  assert.deepEqual(rates("<Cube currency='USD' rate='1.0707'/><Cube currency=\"GBP\" rate=\"0.83\"/>"), { EUR: 1, USD: 1.0707, GBP: 0.83 });
  assert.equal(rates("<html>"), null);
});
test("two brokers become one portfolio in Interactive Brokers' base", () => {
  const flex = { v: 1, base: "EUR", asof: "2026-12-18", cash: 50, pos: [{ s: "MSFT", v: 100, c: 80, u: "USD" }] };
  const w = whole(flex, [{ n: "DEGIRO", snap: read([pos({}), pos({}, { currency: "GBX", price: "800", cost_basis: null })]) }], fx);
  assert.deepEqual([w.base, w.asof, w.cash, w.left], ["EUR", "2026-12-18", 130, []]);
  assert.deepEqual(w.pos.map((p) => [p.b, p.v, p.c]), [["Interactive Brokers", 100, 80], ["DEGIRO", 1600, 1200], ["DEGIRO", 100, null]]);
});
test("alone, a broker is shown in the currency most of it is in; what has no rate or price is named", () => {
  const w = whole(null, [{ n: "Kraken", snap: read([pos({}), pos({ description: "Odd" }, { price: null })], [{ currency: "XYZ", amount: "3" }]) }], fx);
  assert.equal(w.base, "USD"); assert.equal(w.pos[0].v, 2000); assert.deepEqual(w.left, ["XYZ cash at Kraken", "Odd at Kraken"]);
});
test("Interactive Brokers alone needs no rates; nothing read is nothing", () => {
  assert.equal(whole({ base: "EUR", cash: 1, pos: [{ v: 1 }] }, [], null).pos[0].b, "Interactive Brokers");
  assert.equal(whole(null, [{ n: "X", snap: null }], fx), null);
});
