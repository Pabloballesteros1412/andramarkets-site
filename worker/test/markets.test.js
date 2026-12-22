// The live prices' routes with Yahoo stubbed: no network.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";
import { candlesOf } from "../src/markets.js";

const ORIGIN = "https://andramarkets.com";
let calls, answer, store;
async function call(path) {
  const waits = [];
  const res = await worker.fetch(new Request("https://api.test" + path, { headers: { Origin: ORIGIN } }), { ALLOWED_ORIGINS: ORIGIN }, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return { res, body: await res.json() };
}
const row = (symbol, meta, at = [], close = []) => ({ symbol, response: [{ meta, timestamp: at, indicators: { quote: [{ close }] } }] });

beforeEach(() => {
  calls = [];
  store = new Map();
  answer = () => ({});
  globalThis.caches = { default: { match: async (r) => (store.has(r.url) ? store.get(r.url).clone() : undefined), put: async (r, v) => { store.set(r.url, v); } } };
  globalThis.fetch = async (url) => {
    const u = new URL(url);
    calls.push(u);
    const out = answer(u);
    return out instanceof Response ? out : new Response(JSON.stringify(out));
  };
});

test("spark: last, previous close and the session's line; the same symbols in another order come from the cache", async () => {
  answer = () => ({ spark: { result: [row("AAPL", { regularMarketPrice: 342.01, previousClose: 337.76, chartPreviousClose: 300, regularMarketTime: 10, regularMarketDayHigh: 343, regularMarketDayLow: 336, regularMarketVolume: 5 }, [1, 2, 3], [338, null, 341])] } });
  const a = await call("/spark?s=aapl,%5EGSPC");
  assert.equal(a.res.status, 200);
  assert.deepEqual(a.body.q.AAPL, { p: 342.01, pv: 337.76, h: 343, l: 336, t: 10, v: 5, c: [338, 341, 342.01] });
  assert.match(a.res.headers.get("Cache-Control"), /s-maxage=60\b/);
  const b = await call("/spark?s=%5EGSPC,AAPL");
  assert.equal(b.res.headers.get("X-Cache"), "HIT");
  assert.equal(calls.length, 1);
});

test("spark: a coin is measured against its price 24 hours before, not the midnight close", async () => {
  const now = 1_000_000, at = [now - 90000, now - 86400, now - 40000, now - 60];
  answer = (u) => ({ spark: { result: u.searchParams.get("symbols") === "BTC-USD" ? [row("BTC-USD", { regularMarketPrice: 110, previousClose: 105, regularMarketTime: now }, at, [90, 100, 104, 109])] : [row("SPY", { regularMarketPrice: 2, previousClose: 1 })] } });
  const { body } = await call("/spark?s=BTC-USD,SPY");
  assert.equal(body.q["BTC-USD"].pv, 100);
  assert.deepEqual(body.q["BTC-USD"].c, [100, 104, 109, 110]);
  assert.equal(body.q.SPY.pv, 1);
  assert.equal(calls.length, 2, "coins are asked apart: they need two days");
});

test("spark: twenty symbols a request, at most a hundred, and one failed batch does not lose the others", async () => {
  const S = Array.from({ length: 40 }, (_, i) => "T" + String(i).padStart(3, "0"));
  answer = (u) => (u.searchParams.get("symbols").includes("T000") ? new Response("no", { status: 500 }) : { spark: { result: [row("T020", { regularMarketPrice: 3, previousClose: 2 })] } });
  const a = await call("/spark?s=" + S.join(","));
  assert.equal(a.body.q.T020.p, 3);
  assert.equal(calls.length, 3, "two batches, the failed one asked again of the second host");
  const many = await call("/spark?s=" + Array.from({ length: 101 }, (_, i) => "A" + i).join(","));
  assert.equal(many.res.status, 400);
});

test("candles: whole bars only, and only the lengths the pages offer", async () => {
  answer = () => ({ chart: { result: [{ meta: { shortName: "Nvidia", currency: "USD" }, timestamp: [1, 2], indicators: { quote: [{ open: [1, null], high: [3, 3], low: [1, 1], close: [2.123456789, 2], volume: [null, 4] }] } }] } });
  const a = await call("/candles?s=NVDA&tf=1h");
  assert.deepEqual(a.body.c, [[1, 1, 3, 1, 2.12346, 0]]);
  assert.equal(calls[0].searchParams.get("interval"), "60m");
  for (const tf of ["2m", "constructor", "__proto__"]) assert.equal((await call(`/candles?s=NVDA&tf=${tf}`)).res.status, 400);
});

test("a symbol that could carry anything else is refused before Yahoo is asked", async () => {
  for (const q of ["/candles?s=..%2Fv1", "/spark?s=A%20B", "/headlines?s=%3Cb%3E", "/spark?s="]) assert.equal((await call(q)).res.status, 400, q);
  assert.equal(calls.length, 0);
});

test("an unknown symbol is a 404; Yahoo's limit is busy", async () => {
  answer = () => new Response("{}", { status: 404 });
  assert.equal((await call("/candles?s=ZZZZQ")).body.error.code, "not_found");
  answer = () => new Response("{}", { status: 429 });
  const b = await call("/candles?s=NVDA");
  assert.equal(b.body.error.code, "busy");
  assert.equal(b.res.headers.get("Retry-After"), "60");
});

test("find, movers and headlines are cut to what the pages draw; only https links pass", async () => {
  answer = (u) => {
    if (u.pathname.includes("screener")) return { finance: { result: [{ quotes: [{ symbol: "NVDA", shortName: "Nvidia" }, { symbol: "bad symbol" }] }] } };
    if (u.searchParams.get("newsCount") === "0") return { quotes: [{ symbol: "SAN.MC", shortname: "Santander", quoteType: "EQUITY", exchDisp: "Madrid" }, { symbol: "X", quoteType: "OPTION" }] };
    return { news: [{ title: "A", publisher: "P", link: "https://a.example/", providerPublishTime: 5, relatedTickers: ["NVDA"] }, { title: "B", link: "javascript:alert(1)", providerPublishTime: 6 }] };
  };
  assert.deepEqual((await call("/find?q=santander")).body.results, [{ s: "SAN.MC", n: "Santander", k: "Share", x: "Madrid" }]);
  assert.deepEqual((await call("/movers")).body.gain, [{ s: "NVDA", n: "Nvidia" }]);
  assert.deepEqual((await call("/headlines")).body.items, [{ t: "A", p: "P", u: "https://a.example/", a: 5, r: ["NVDA"] }]);
});

test("the last trade Yahoo sends as a bar of its own joins the bar it belongs to", () => {
  const bar = (rows) => ({ timestamp: rows.map((k) => k[0]), indicators: { quote: [{ open: rows.map((k) => k[1]), high: rows.map((k) => k[2]), low: rows.map((k) => k[3]), close: rows.map((k) => k[4]), volume: rows.map((k) => k[5]) }] } });
  const r = bar([[0, 10, 12, 9, 11, 5], [3600, 11, 13, 10, 12, 6], [5400, 14, 14, 14, 14, 0]]);
  assert.deepEqual(candlesOf(r, 3600), [[0, 10, 12, 9, 11, 5], [3600, 11, 14, 10, 14, 6]]);
  assert.equal(candlesOf(r).length, 3);
});

test("a session missing from an index's days is made from its five minutes", async () => {
  const D = 86400, res = (ts, rows) => ({ chart: { result: [{ meta: { regularMarketTime: 20 * D + 3900, shortName: "X" }, timestamp: ts, indicators: { quote: [{ open: rows.map((k) => k && k[0]), high: rows.map((k) => k && k[1]), low: rows.map((k) => k && k[2]), close: rows.map((k) => k && k[3]), volume: rows.map((k) => k && k[4]) }] } }] } });
  answer = (url) => (url.href.includes("interval=5m") ? res([20 * D + 3300, 20 * D + 3600], [[5, 7, 4, 6, 1], [6, 9, 5, 8, 2]]) : res([18 * D, 19 * D, 20 * D], [[1, 2, 1, 2, 9], [2, 3, 2, 3, 9], null]));
  const { body } = await call("/candles?s=%5EX&tf=1d");
  assert.deepEqual(body.c.map((k) => k.slice(1)), [[1, 2, 1, 2, 9], [2, 3, 2, 3, 9], [5, 9, 4, 8, 3]]);
});
