// The MCP server against a pretend site and repository: node --test supabase/functions/mcp/test/*.test.js
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { handle, clearCache, TOOLS, SITE, REPO } from "../server.js";
import { limiter } from "../limit.js";

const NOTE = { date: "2026-12-11", published: true, edition: "75", note: { headline: "Asia sells off", standfirst: "S", takeaways: ["a"], desk_view: "d", watching: ["w"], equities: "E", rates: "R" },
  closes: { spx: { last: 7066.17, chg: 0.28, stale: false }, ust10y: { last: 4.88, chg: -5, stale: false } }, charts: { movers: { leaders: [["AVGO", 2.1]], laggards: [["CVX", -3]] }, risk: { score: 0.03, label: "Neutral" } }, source: { repo: "x" } };
const CAL = `<main><p class="note__meta">Official schedules. Updated 13 Dec 2026, 4:20 am ET. Times in New York and Madrid.</p>
<section class="cw__panel" id="d-2026-12-07" data-day="2026-12-07" data-label="Monday 7 Dec"><ol class="cw__list">
<li class="cw__row is-high" data-kind="macro" data-region="Euro area" data-imp="High"><div class="cw__time"><time datetime="2026-12-07T10:00:00+00:00">5:00 am</time><small>11:00 am Madrid</small></div><div class="cw__what"><p class="cw__title"><a href="https://ec.europa.eu/eurostat">GDP, update, Q3 2026</a></p><p class="cw__sub">Euro area · Macro · Eurostat</p></div><div class="cw__figs"><div class="cw__fig"><span>Previous</span><span class="mv mv--up">+0.6%</span> q/q</div><div class="cw__fig"><span>Actual</span><a class="cw__act" href="x"><span class="mv mv--up">+0.4%</span> q/q <svg class="icon"><use href="#i"/></svg></a></div></div></li>
<li class="cw__row" data-kind="earnings" data-region="US" data-er="us" data-imp="Medium"><div class="cw__time">After close</div><div class="cw__what"><p class="cw__title"><span translate="no">Toll Brothers, Inc., TOL</span></p><p class="cw__sub">US · Earnings · Confirmed date · Quarterly results</p></div><div class="cw__figs"><div class="cw__fig"><span>Estimate</span>Est. EPS 4.85</div><div class="cw__fig"><span>Actual</span><a class="cw__act" href="y">EPS 4.11</a></div><span class="cl__react"><span class="cl__rlabel">First session</span> <span class="mv mv--down">−5.48%</span></span></div></li>
</ol></section>
<section class="cw__panel" id="d-2026-12-08" data-day="2026-12-08"><ol class="cw__list"><li class="cw__row" data-kind="market" data-region="US" data-imp="Medium"><div class="cw__time">All day</div><div class="cw__what"><p class="cw__title"><a href="https://fed">Fed blackout period ends at midnight</a></p><p class="cw__sub">US · Market structure · Federal Reserve, blackout policy</p></div><div class="cw__figs"></div></li></ol></section></main>`;
const FILES = {
  [SITE + "/assets/search-index.js"]: 'window.ANDRA_SEARCH=[{g:"Companies",t:"Est\\xE9e Lauder",m:"EL",u:"companies/el/",k:"EL cosmetics"},{g:"Close notes",t:"Asia sells off",m:"11 Dec 2026",u:"reports/2026-12-11/",k:"Friday"},{g:"Close notes",t:"Risk off",m:"10 Dec 2026",u:"reports/2026-12-10/",k:"Thursday"},{g:"Pages",t:"Bitcoin",m:"Page",u:"crypto/bitcoin/",k:"btc"},{g:"Pages",t:"Solana",m:"Crypto, SOL",u:"crypto/solana/",k:"sol"},{g:"Pages",t:"Fed \\u2019 Rates",m:"Markets",u:"fed-rates/",k:"yield curve"}];',
  [REPO + "/notes/2026-12-11.json"]: JSON.stringify(NOTE),
  [REPO + "/notes/2026-12-10.json"]: JSON.stringify({ ...NOTE, date: "2026-12-10", published: false }),
  [REPO + "/reports/index.json"]: JSON.stringify({ reports: [{ slug: "a-nvidia", date: "2026-10-01", type: "research", title: "Nvidia", summary: "Chips", tags: ["equities"], pages: 7 }, { slug: "b-week", date: "2026-12-12", type: "weekly", title: "Hike, then slide", summary: "The Fed", tags: ["rates"], pages: 9 }] }),
  [REPO + "/reports/text/a-nvidia.txt"]: "N".repeat(50000),
  [REPO + "/filings/index.json"]: JSON.stringify({ entities: [
    { ticker: "AAPL", name: "Apple Inc.", kind: "company", filings: [{ form: "10-Q", period: "2026-06-27", filed: "2026-08-01", accession: "0001", file: "AAPL/0001.json", findings: 1 }, { form: "10-K", period: "2026-09-26", filed: "2026-11-03", accession: "0002", file: "AAPL/0002.json", findings: 2 }] },
    { ticker: "F1067983", name: "Berkshire Hathaway", kind: "fund", filings: [{ form: "13F-HR", period: "2026-09-30", filed: "2026-11-16", accession: "0003", file: "F1067983/0003.json", findings: 0 }] }] }),
  [REPO + "/filings/AAPL/0002.json"]: JSON.stringify({ url: "https://www.sec.gov/x.htm", pages_total: 3, sections: { "1A": "Risk Factors" }, brief: ["Sales up 15%."], usage: { model: "m" },
    findings: [{ value: "60%", label: "Indirect sales", category: "products", phrase: "about 60%", kind: "neutral", section: "1A", page: "4", at: [1, 2, 3, 4] }, { value: "$100B", label: "Buyback", category: "capital", phrase: "a new $100B program", kind: "good", section: "5", page: "20" }],
    pages: [{ n: 1, label: "1", blocks: [{ t: "FORM 10-K" }, { t: "Apple Inc." }] }, { n: 2, label: "2", blocks: [{ t: "P".repeat(30000) }] }, { n: 3, label: "3", blocks: [{ t: "Q".repeat(30000) }] }] }),
  [SITE + "/calendar/"]: CAL,
  [SITE + "/fed-rates/"]: '<script type="application/json" id="fr-data">' + JSON.stringify({ curve: { tenors: ["2Y", "10Y"], dates: { now: "11 Dec 2026" }, curves: { now: [4.74, 4.88] } }, path: { meetings: ["Jan '27"], now: [4.34], ago: [4.3], ago_label: "Priced 13 Nov 2026", ref: 4.14 }, spreads: { dates: ["2026-12-10", "2026-12-11"], series: [{ name: "2s10s", values: [0.15, 0.14] }] } }) + "</script>",
  [SITE + "/companies/el/"]: '<script type="application/json" id="co-data">' + JSON.stringify({ t: "EL", name: "Estée Lauder", price: 110, date: "2026-12-08", cur: "$", fcur: "$", bn: "S&P 500", peers: [{ t: "EL", n: "Estée Lauder", pe: 30, g: 2, om: 10, de: 150, dy: 1.2 }, { t: "PG", n: "Procter", pe: 25, g: 3, om: 22, de: 60, dy: 2.4 }], fy: "Jun 2026", years: { years: ["Jun 2026"], rev: [15.2] }, hist: [["2026-12-05", 100], ["2026-12-08", 110]] }) + "</script>",
  [SITE + "/dashboards/fx-majors/"]: '<script type="application/json" id="dd-data">' + JSON.stringify({ kind: "perf", sign: true, names: ["Euro"], ranges: { "1D": { values: [1.19512], from: ["2026-12-10"], to: ["2026-12-11"] } } }) + "</script>",
  [SITE + "/dashboards/commodities/"]: '<script type="application/json" id="dd-data">' + JSON.stringify({ kind: "lines", dates: ["2026-12-10", "2026-12-11"], series: [{ name: "WTI crude", values: [81.9, 77.2] }, { name: "Gold", values: [3740, null] }] }) + "</script>",
  [SITE + "/world/"]: '<script type="application/json" id="wm-data">' + JSON.stringify({ axes: [{ k: "ytd", label: "Index return, year to date", unit: "%" }], markets: [{ iso: "JPN", name: "Japan", index: "Nikkei 225" }, { iso: "USA", name: "United States", index: "S&P 500" }], figures: { JPN: { ytd: { v: 14.35, when: "11 Dec 2026", src: "Yahoo Finance" } }, USA: {} } }) + "</script>",
  [SITE + "/fx/"]: '<script type="application/json" id="fx-data">' + JSON.stringify({ pairs: [{ key: "eurusd", name: "EUR/USD", quote: "USD per EUR", group: "major", ccy: "EUR" }], hist: { dates: ["2026-12-10", "2026-12-11"], series: { eurusd: [1.0892, 1.0762] } }, moves: { eurusd: { d1: -1.195, w1: -0.4, m1: -3.6, ytd: -8.4 } } }) + "</script>",
  [SITE + "/crypto/bitcoin/"]: '<script type="application/json" id="btc-data">' + JSON.stringify({ start: "2026-12-09", p: [50000, 40000, 44000, 46900], now: ["2026-12-13", 48235], halvings: ["2024-04-20"] }) + "</script>",
  [SITE + "/crypto/prices/"]: '<p class="note__meta"><span>CoinGecko</span><span>Updated 13 Dec 2026, 09:48 UTC</span></p><p class="fr__intro">The whole crypto market, $1.78tn, and who holds what share of it.</p><div class="mk-row"><span>Bitcoin</span><i><b style="width:54.53%"></b></i><span>54.5%</span></div><table><tbody><tr><th scope="row"><a href="../../crypto/bitcoin/">Bitcoin</a> <span class="cs-sym">BTC</span></th><td style="background:rgba(1,2,3,0.1)">+1.3%</td><td>+9.9%</td><td>−29.5%</td><td>−46.5%</td></tr></tbody></table><table><tbody><tr><th scope="row"><a href="../../crypto/bitcoin/">Bitcoin</a> <span class="cs-sym">BTC</span></th><td>+1.3%</td><td>+9.9%</td><td>−29.5%</td><td>−46.5%</td></tr></tbody></table>',
  [SITE + "/hedge-fund-data/ships/data.js"]: 'window.HFDATA={"PW":{"dates":["2026-11-29","2026-12-06"],"n":8,"cp":[{"name":"Suez Canal","t":[40,41,42,43,44,45,46,47],"tk":[1,1,1,1,1,1,1,1],"ct":[2,2,2,2,2,2,2,2],"db":[3,3,3,3,3,3,3,3],"gc":[0,0,0,0,0,0,0,0],"live":0}]},"AIS":{"sampled":"x","v":[[1,2,3]]}};',
  [SITE + "/hedge-fund-data/insiders/data.js"]: 'window.HFDATA={"fetched":"2026-12-13T15:27:36Z","trades":[{"t":"NVDA","c":"Nvidia Corp","d":"2026-11-19","k":"S","sh":10,"px":150,"v":1500,"roles":["Officer"],"o":["1"]},{"t":"ANTX","c":"AN2","d":"2026-12-04","k":"P","sh":5,"px":7,"v":35,"roles":["Director"],"o":[]}],"acts":[]}',
};
let fetched = [];
const ctx = { fetch: async (url) => { fetched.push(url); return url in FILES ? new Response(FILES[url]) : new Response("no", { status: 404 }); } };
beforeEach(() => { clearCache(); fetched = []; });

const post = (body, headers = {}) => handle(new Request("https://x/functions/v1/mcp", { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }), ctx);
async function call(name, args) {
  const r = await (await post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } })).json();
  return { error: !!r.result.isError, data: r.result.isError ? r.result.content[0].text : JSON.parse(r.result.content[0].text) };
}

test("initialize answers with the asked protocol version, or the newest it knows", async () => {
  const a = await (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } })).json();
  assert.equal(a.result.protocolVersion, "2025-03-26");
  assert.equal(a.result.serverInfo.name, "andra-markets");
  assert.ok(a.result.capabilities.tools);
  const b = await (await post({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2099-01-01" } })).json();
  assert.equal(b.result.protocolVersion, "2025-06-18");
});

test("tools/list: every tool is read-only and has an object schema", async () => {
  const r = await (await post({ jsonrpc: "2.0", id: 1, method: "tools/list" })).json();
  assert.equal(r.result.tools.length, TOOLS.length);
  for (const t of r.result.tools) {
    assert.match(t.name, /^[a-z_]+$/);
    assert.equal(t.inputSchema.type, "object");
    assert.equal(t.annotations.readOnlyHint, true);
    assert.equal(t.run, undefined);
  }
});

test("the transport: notifications, batches, bad input, other methods", async () => {
  assert.equal((await post({ jsonrpc: "2.0", method: "notifications/initialized" })).status, 202);
  assert.equal((await (await post({ jsonrpc: "2.0", id: 5, method: "ping" })).json()).id, 5);
  const batch = await (await post([{ jsonrpc: "2.0", id: 1, method: "ping" }, { jsonrpc: "2.0", method: "notifications/x" }, { jsonrpc: "2.0", id: 2, method: "nope" }])).json();
  assert.deepEqual(batch.map((x) => x.id), [1, 2]);
  assert.equal(batch[1].error.code, -32601);
  const bad = await post("{nope");
  assert.equal(bad.status, 400);
  assert.equal((await bad.json()).error.code, -32700);
  assert.equal((await post("x".repeat(70000))).status, 413);
  assert.equal((await (await post({ id: 1, method: "ping" })).json()).error.code, -32600);
  assert.equal((await (await post({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "drop_tables" } })).json()).error.code, -32602);
  const get = (h) => handle(new Request("https://x/mcp", { headers: h }), ctx);
  assert.equal((await get({ Accept: "text/event-stream" })).status, 405);
  assert.equal((await (await get({})).json()).site, SITE);
  const pre = await handle(new Request("https://x/mcp", { method: "OPTIONS" }), ctx);
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get("Access-Control-Allow-Headers"), /mcp-protocol-version/);
  assert.equal((await handle(new Request("https://x/mcp", { method: "DELETE" }), ctx)).status, 405);
});

test("search_site reads the minified index and ranks titles first", async () => {
  const a = await call("search_site", { query: "lauder" });
  assert.equal(a.data.results[0].title, "Estée Lauder");
  assert.equal(a.data.results[0].url, SITE + "/companies/el/");
  assert.equal((await call("search_site", { query: "yield curve" })).data.results[0].title, "Fed ’ Rates");
  assert.equal((await call("search_site", {})).error, true);
  assert.equal((await call("search_site", { query: "a", section: "Secrets" })).error, true);
});

test("close notes: the latest by default, and only notes the site lists", async () => {
  assert.deepEqual((await call("list_close_notes", { from: "2026-12-11" })).data.notes.map((n) => n.date), ["2026-12-11"]);
  const n = (await call("get_close_note", {})).data;
  assert.equal(n.date, "2026-12-11");
  assert.equal(n.sections.rates, "R");
  assert.deepEqual(n.closes.ust10y, { last: 4.88, change: -5, unit: "bp" });
  assert.equal(n.source, undefined);
  // listed on the site but marked unpublished in the repository: not handed out
  assert.equal((await call("get_close_note", { date: "2026-12-10" })).error, true);
  // not listed: the file is never asked for
  fetched = [];
  const miss = await call("get_close_note", { date: "2026-12-09" });
  assert.equal(miss.error, true);
  assert.ok(!fetched.some((u) => u.includes("2026-12-09")));
  assert.equal((await call("get_close_note", { date: "../../secrets" })).error, true);
});

test("get_research_report reads a report's text in parts, and only a listed one", async () => {
  let r = (await call("get_research_report", { slug: "a-nvidia" })).data;
  assert.equal(r.title, "Nvidia");
  assert.equal(r.text.length, 40000);
  assert.equal(r.next_offset, 40000);
  assert.equal(r.pdf, SITE + "/research/pdf/a-nvidia.pdf");
  r = (await call("get_research_report", { slug: "a-nvidia", offset: 40000 })).data;
  assert.equal(r.text.length, 10000);
  assert.equal(r.next_offset, undefined);
  for (const slug of ["../notes/2026-12-10", "nope", "", 5]) assert.equal((await call("get_research_report", { slug })).error, true);
  assert.ok(!fetched.some((u) => u.includes("..") || u.includes("nope")));
  const missing = await call("get_research_report", { slug: "b-week" });   // listed, its text not written yet
  assert.equal(missing.error, true);
  assert.match(missing.data, /not ready yet.*The Fed/);
});

test("list_filings lists what the Analyzer has read, newest first", async () => {
  let r = (await call("list_filings", {})).data;
  assert.deepEqual(r.filings.map((f) => f.accession), ["0003", "0002", "0001"]);
  assert.equal(r.filings[1].url, SITE + "/analyzer/?t=AAPL");
  r = (await call("list_filings", { query: "apple", form: "10-k" })).data;
  assert.deepEqual(r.filings.map((f) => f.accession), ["0002"]);
  assert.equal((await call("list_filings", { kind: "fund" })).data.total, 1);
  assert.equal((await call("list_filings", { from: "2026-11-10" })).data.total, 1);
  assert.equal((await call("list_filings", { kind: "bank" })).error, true);
});

test("get_filing reads the brief and findings, then the filing's own pages", async () => {
  let r = (await call("get_filing", { ticker: "aapl" })).data;
  assert.equal(r.accession, "0002");   // the latest
  assert.deepEqual(r.brief, ["Sales up 15%."]);
  assert.deepEqual(r.findings[0], { value: "60%", label: "Indirect sales", category: "products", reads: "neutral", phrase: "about 60%", section: "Risk Factors", page: "4" });
  assert.equal(r.sec, "https://www.sec.gov/x.htm");
  assert.equal(r.other_filings[0].accession, "0001");
  assert.equal(r.pages, undefined);
  r = (await call("get_filing", { ticker: "AAPL", pages: "1" })).data;
  assert.deepEqual(r.pages, [{ page: 1, label: "1", text: "FORM 10-K\nApple Inc." }]);
  assert.equal(r.findings, undefined);
  r = (await call("get_filing", { ticker: "AAPL", pages: "2-3" })).data;   // two long pages: one now, the other on asking
  assert.equal(r.pages.length, 1);
  assert.match(r.more, /pages 3-3/);
  for (const a of [{ ticker: "ZZZ" }, { ticker: "AAPL", accession: "9999" }, { ticker: "AAPL", pages: "9" }, { ticker: "AAPL", pages: "x" }, { ticker: "../x" }, {}]) assert.equal((await call("get_filing", a)).error, true);
  assert.ok(!fetched.some((u) => u.includes("..")));
});

test("list_research filters and links the PDF", async () => {
  const r = (await call("list_research", { type: "weekly" })).data;
  assert.equal(r.total, 1);
  assert.equal(r.reports[0].pdf, SITE + "/research/pdf/b-week.pdf");
  assert.equal((await call("list_research", { query: "nvidia", tag: "equities" })).data.total, 1);
});

test("get_calendar reads the rows, earnings with their figures", async () => {
  const c = (await call("get_calendar", {})).data;
  assert.deepEqual(c.events.map((e) => e.kind), ["macro", "market"]);
  assert.deepEqual({ ...c.events[0] }, { date: "2026-12-07", time_new_york: "5:00 am", time_utc: "2026-12-07T10:00:00+00:00", title: "GDP, update, Q3 2026", region: "Euro area", kind: "macro", importance: "High", source: "Eurostat", link: "https://ec.europa.eu/eurostat", previous: "+0.6% q/q", actual: "+0.4% q/q" });
  const e = (await call("get_calendar", { query: "toll" })).data.events[0];
  assert.equal(e.title, "Toll Brothers, Inc., TOL");
  assert.equal(e.estimate, "Est. EPS 4.85");
  assert.equal(e.actual, "EPS 4.11");
  assert.equal(e.first_session, "−5.48%");
  assert.equal((await call("get_calendar", { from: "2026-12-08" })).data.total, 1);
  assert.equal((await call("get_calendar", { from: "8 Dec" })).error, true);
});

test("get_fed_rates reads the page's JSON", async () => {
  const f = (await call("get_fed_rates", { history: 2 })).data;
  assert.deepEqual(f.treasury_curve.curves.now, [4.74, 4.88]);
  assert.deepEqual(f.curve_spreads.series[0], { name: "2s10s", date: "2026-12-11", value: 0.14, history: [["2026-12-10", 0.15], ["2026-12-11", 0.14]] });
});

test("hedge fund data: the list, a filter, and ships without the vessel positions", async () => {
  assert.ok((await call("get_hedge_fund_data", {})).data.datasets.insider_trades);
  const s = (await call("get_hedge_fund_data", { dataset: "shipping_chokepoints", query: "suez" })).data;
  assert.equal(s.chokepoints[0].average_7d, 44);
  assert.deepEqual(s.chokepoints[0].total_last_days, [41, 42, 43, 44, 45, 46, 47]);
  const t = (await call("get_hedge_fund_data", { dataset: "insider_trades", query: "nvda", side: "sell" })).data;
  assert.equal(t.total, 1);
  assert.equal(t.trades[0].side, "sell");
  assert.equal((await call("get_hedge_fund_data", { dataset: "everything" })).error, true);
});

test("a source that fails gives a tool error, and answers are kept between calls", async () => {
  const down = await call("get_central_banks", {});
  assert.equal(down.error, true);
  assert.doesNotMatch(down.data, /andramarkets\.com|github/);
  await call("list_research", {});
  await call("list_research", { type: "weekly" });
  assert.equal(fetched.filter((u) => u.endsWith("reports/index.json")).length, 1);
});

test("get_company finds a page by ticker or name and reads its figures", async () => {
  const c = (await call("get_company", { company: "el", history: 1 })).data;
  assert.equal(c.name, "Estée Lauder");
  assert.equal(c.price_date, "2026-12-08");
  assert.equal(c.price_change_pct["1_session"], 10);
  assert.equal(c.ratios.pe, 30);
  assert.deepEqual(c.sector_peers.map((p) => p.ticker), ["PG"]);
  assert.deepEqual(c.closes, [["2026-12-08", 110]]);
  assert.equal((await call("get_company", { company: "lauder" })).data.ticker, "EL");
  assert.equal((await call("get_company", { company: "../fed-rates" })).error, true);
  assert.equal((await call("get_company", {})).error, true);
});

test("dashboards, world markets and FX", async () => {
  const fx = (await call("get_dashboard", { dashboard: "fx-majors" })).data;
  assert.match(fx.unit, /stronger dollar/);
  assert.deepEqual(fx.ranges["1D"], { from: "2026-12-10", to: "2026-12-11", values: [1.1951] });
  const co = (await call("get_dashboard", { dashboard: "commodities", history: 2 })).data;
  assert.deepEqual(co.series[0], { name: "WTI crude", date: "2026-12-11", value: 77.2, history: [["2026-12-10", 81.9], ["2026-12-11", 77.2]] });
  assert.equal(co.series[1].date, "2026-12-10"); // the last day it has a figure for
  assert.equal((await call("get_dashboard", { dashboard: "secrets" })).error, true);
  assert.equal((await call("get_world_markets", {})).data.markets[0].ytd, 14.35);
  assert.deepEqual((await call("get_world_markets", { country: "jpn" })).data.markets[0].ytd, { value: 14.35, when: "11 Dec 2026", source: "Yahoo Finance" });
  assert.equal((await call("get_world_markets", { country: "atlantis" })).error, true);
  const p = (await call("get_fx", { pair: "EUR/USD" })).data.pairs[0];
  assert.equal(p.rate, 1.0762);
  assert.equal(p.change_pct.day, -1.195);
});

test("get_crypto: the market, and a coin with today's price as its last point", async () => {
  const m = (await call("get_crypto", {})).data;
  assert.equal(m.market_value, "$1.78tn");
  assert.equal(m.updated, "CoinGecko · Updated 13 Dec 2026, 09:48 UTC");
  assert.deepEqual(m.shares, [{ part: "Bitcoin", share: "54.5%" }]);
  assert.deepEqual(m.moves, [{ coin: "Bitcoin", symbol: "BTC", day: "+1.3%", week: "+9.9%", month: "−29.5%", year: "−46.5%" }]);
  const b = (await call("get_crypto", { coin: "BTC", history: 2 })).data;
  assert.equal(b.price_usd, 48235);
  assert.equal(b.change_pct.day, 2.85);
  assert.equal(b.record_high_usd, 50000);
  assert.deepEqual(b.daily_closes, [["2026-12-12", 46900], ["2026-12-13", 48235]]);
  assert.equal((await call("get_crypto", { coin: "dogecoin" })).error, true);
  assert.equal((await call("get_crypto", { section: "wallets" })).error, true);
});

test("the use limit: a refused call gets 429, and a limiter that fails lets the call through", async () => {
  const ping = (c) => handle(new Request("https://x/functions/v1/mcp", { method: "POST", headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.7, 10.0.0.1" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping" }) }), c);
  const sent = [];
  const db = (answer, status = 200) => async (url, o) => { sent.push({ url, body: JSON.parse(o.body), auth: o.headers.Authorization }); return new Response(JSON.stringify(answer), { status }); };
  let r = await ping({ ...ctx, limit: limiter({ url: "https://p.supabase.co/", key: "service-key-0123456789abcdef", fetch: db(false) }) });
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("Retry-After"), "60");
  assert.equal(sent[0].url, "https://p.supabase.co/rest/v1/rpc/mcp_hit");
  assert.match(sent[0].body.p_key, /^[0-9a-f]{32}$/);   // a hash, never the address
  assert.ok(!JSON.stringify(sent[0]).includes("203.0.113.7"));
  assert.equal((await ping({ ...ctx, limit: limiter({ url: "https://p.supabase.co", key: "k".repeat(20), fetch: db(true) }) })).status, 200);
  assert.equal((await ping({ ...ctx, limit: limiter({ url: "https://p.supabase.co", key: "k".repeat(20), fetch: db({ message: "down" }, 500) }) })).status, 200);
  assert.equal((await ping({ ...ctx, limit: limiter({ url: "https://p.supabase.co", key: "k".repeat(20), fetch: async () => { throw new Error("no network"); } }) })).status, 200);
  assert.equal(limiter({ url: "", key: "" }), null);
  // GET and OPTIONS are not counted
  const n = sent.length;
  await handle(new Request("https://x/functions/v1/mcp"), { ...ctx, limit: limiter({ url: "https://p.supabase.co", key: "k".repeat(20), fetch: db(false) }) });
  assert.equal(sent.length, n);
});
