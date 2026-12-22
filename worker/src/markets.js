/* The live prices of Live Markets, the homepage's tape, Crypto and Connections
   (owner, 22 Dec 2026: the site draws its own quotes and charts, with no
   widgets of anyone else's). Every answer comes from Yahoo Finance's public
   endpoints, which need no key, is cut down to what the pages draw and is
   cached at the edge, so a hundred readers cost Yahoo one request.

   To change the source, change this file: the pages know only these answers.

     /spark?s=^GSPC,AAPL   up to 100 symbols: last, previous close, the day's low
                           and high, volume, time and a short line of the session.
                           A coin's "previous" is its price 24 hours before.
     /candles?s=AAPL&tf=1d candles of 5 minutes, an hour, a day or a week
     /find?q=santander     symbols that match a name or a ticker
     /movers               the US session's most active, gainers and losers
     /headlines?s=NVDA     headlines on a symbol; without s, on the markets */

const HOSTS = ["https://query1.finance.yahoo.com", "https://query2.finance.yahoo.com"];
export const SYMBOL = /^[A-Z0-9^][A-Z0-9.^=&-]{0,19}$/;
export const MARKET_TTL = { spark: 60, candles: 60, find: 86400, movers: 60, headlines: 300 };
const MAX_SYMBOLS = 100;
const BATCH = 20; // Yahoo answers at most twenty symbols a request
const LINE = 26;
// What each candle length asks of Yahoo: [its name there, how far back].
const FRAMES = { "5m": ["5m", "5d"], "1h": ["60m", "3mo"], "1d": ["1d", "5y"], "1wk": ["1wk", "10y"] };
const SPAN = { "5m": 300, "1h": 3600, "1d": 86400, "1wk": 604800 };
const TOPICS = ["^GSPC", "^STOXX50E", "CL=F", "^TNX"]; // what the front headlines are asked by
const KINDS = { EQUITY: "Share", ETF: "Fund", INDEX: "Index", CURRENCY: "Currency", CRYPTOCURRENCY: "Crypto", FUTURE: "Future", MUTUALFUND: "Fund" };

export function marketRoutes(ApiError) {
  async function yahoo(path) {
    let last = null;
    for (const host of HOSTS) {
      let res;
      try {
        res = await fetch(host + path, { headers: { "User-Agent": "Mozilla/5.0 (compatible; andramarkets-site)", Accept: "application/json" }, signal: AbortSignal.timeout(8000) });
      } catch (e) {
        last = new ApiError(502, "upstream", "The price source did not answer.");
        continue;
      }
      if (res.status === 404) throw new ApiError(404, "not_found", "No such symbol.");
      if (res.status === 429) { last = new ApiError(503, "busy", "The price source is busy. Try again in a minute.", 60); continue; }
      if (!res.ok) { last = new ApiError(502, "upstream", "The price source did not answer."); continue; }
      try { return await res.json(); } catch (e) { last = new ApiError(502, "upstream", "The price source sent an unreadable answer."); }
    }
    throw last;
  }

  async function sparkBatch(symbols, coins) {
    const span = coins ? "range=2d&interval=15m" : "range=1d&interval=15m";
    const d = await yahoo(`/v7/finance/spark?symbols=${encodeURIComponent(symbols.join(","))}&${span}`);
    const out = {};
    for (const row of (d.spark && d.spark.result) || []) {
      const q = quoteOf(row.response && row.response[0], coins);
      if (q) out[row.symbol] = q;
    }
    return out;
  }

  return {
    async spark(list) {
      const all = list.split(","), jobs = [];
      for (const coins of [false, true]) {
        const part = all.filter((s) => isCoin(s) === coins);
        for (let i = 0; i < part.length; i += BATCH) jobs.push(sparkBatch(part.slice(i, i + BATCH), coins));
      }
      const done = await Promise.allSettled(jobs), ok = done.filter((r) => r.status === "fulfilled");
      if (!ok.length) throw done[0].reason;
      return { q: Object.assign({}, ...ok.map((r) => r.value)) };
    },

    async candles(arg) {
      const [s, tf] = arg.split("|"), [interval, range] = FRAMES[tf];
      const d = await yahoo(`/v8/finance/chart/${encodeURIComponent(s)}?range=${range}&interval=${interval}`);
      const r = d.chart && d.chart.result && d.chart.result[0];
      if (!r || !r.timestamp) throw new ApiError(404, "not_found", "No prices for that symbol.");
      const c = candlesOf(r, SPAN[tf]);
      // Yahoo can leave the last sessions of an index out of its days for a while: each is made here from its five minutes.
      if (tf === "1d" && c.length && !/(=X|=F|-USD)$/.test(s)) {
        const day = (t) => Math.floor(t / 86400), had = new Set(c.map((k) => day(k[0]))), from = day(r.timestamp[r.timestamp.length - 1]) - 6;
        const live = r.meta.regularMarketTime || 0;
        if ([...r.timestamp, live].some((t) => day(t) >= from && !had.has(day(t)))) {
          const five = await yahoo(`/v8/finance/chart/${encodeURIComponent(s)}?range=5d&interval=5m`).catch(() => null);
          const x = five && five.chart && five.chart.result && five.chart.result[0], made = new Map();
          for (const k of x && x.timestamp ? candlesOf(x, SPAN["5m"]) : []) {
            const d = day(k[0]), m = made.get(d);
            if (had.has(d) || d < from) continue;
            if (!m) made.set(d, k.slice()); else { m[2] = Math.max(m[2], k[2]); m[3] = Math.min(m[3], k[3]); m[4] = k[4]; m[5] += k[5]; }
          }
          if (made.has(day(live)) && r.meta.regularMarketVolume) made.get(day(live))[5] = r.meta.regularMarketVolume;
          c.push(...made.values()); c.sort((a, b) => a[0] - b[0]);
        }
      }
      return { s, tf, name: r.meta.shortName || r.meta.longName || s, cur: r.meta.currency || "", c };
    },

    async find(q) {
      const d = await yahoo(`/v1/finance/search?quotesCount=10&newsCount=0&q=${encodeURIComponent(q)}`);
      return { q, results: (d.quotes || []).filter((r) => SYMBOL.test(r.symbol || "") && KINDS[r.quoteType]).slice(0, 8)
        .map((r) => ({ s: r.symbol, n: r.shortname || r.longname || r.symbol, k: KINDS[r.quoteType], x: r.exchDisp || "" })) };
    },

    async movers() {
      const ids = { active: "most_actives", gain: "day_gainers", lose: "day_losers" };
      const lists = await Promise.all(Object.entries(ids).map(async ([k, id]) => {
        const d = await yahoo(`/v1/finance/screener/predefined/saved?count=12&scrIds=${id}`);
        const rows = (d.finance && d.finance.result && d.finance.result[0] && d.finance.result[0].quotes) || [];
        return [k, rows.filter((r) => SYMBOL.test(r.symbol || "")).map((r) => ({ s: r.symbol, n: r.shortName || r.longName || r.symbol }))];
      }));
      return Object.fromEntries(lists);
    },

    async headlines(s) {
      const asks = s === "-" ? TOPICS : [s];
      const got = await Promise.allSettled(asks.map((q) => yahoo(`/v1/finance/search?quotesCount=0&newsCount=10&q=${encodeURIComponent(q)}`)));
      if (got.every((r) => r.status === "rejected")) throw got[0].reason;
      const seen = new Set(), items = [];
      for (const r of got) for (const n of (r.value && r.value.news) || []) {
        if (!n.title || !/^https:\/\//.test(n.link || "") || seen.has(n.title)) continue;
        seen.add(n.title);
        items.push({ t: n.title, p: n.publisher || "", u: n.link, a: n.providerPublishTime, r: (n.relatedTickers || []).filter((x) => SYMBOL.test(x)).slice(0, 3) });
      }
      return { s: s === "-" ? "" : s, items: items.sort((a, b) => b.a - a.a).slice(0, 14) };
    },
  };
}

/* ---- What a request may ask ---- */

export function marketArg(route, params) {
  if (route === "/movers") return "-";
  const one = (v) => {
    const s = String(v || "").trim().toUpperCase();
    if (!SYMBOL.test(s)) throw new Error("Give a symbol such as AAPL.");
    return s;
  };
  if (route === "/headlines") return params.get("s") ? one(params.get("s")) : "-";
  if (route === "/candles") {
    const tf = params.get("tf") || "1d";
    if (!Object.hasOwn(FRAMES, tf)) throw new Error("Candles are 5m, 1h, 1d or 1wk.");
    return `${one(params.get("s"))}|${tf}`;
  }
  // Sorted, so the same symbols in another order are the same cached answer.
  const list = [...new Set(String(params.get("s") || "").split(",").filter(Boolean).map(one))].sort();
  if (!list.length || list.length > MAX_SYMBOLS) throw new Error(`Give 1 to ${MAX_SYMBOLS} symbols.`);
  return list.join(",");
}

/* ---- Shaping ---- */

export function isCoin(s) {
  return /-USD$/.test(s);
}

const fig = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const short = (v) => +v.toPrecision(6);

export function quoteOf(r, coin) {
  const m = r && r.meta, p = m && fig(m.regularMarketPrice);
  if (p == null) return null;
  const at = r.timestamp || [], closes = (r.indicators && r.indicators.quote && r.indicators.quote[0] && r.indicators.quote[0].close) || [];
  let bars = at.map((t, i) => [t, fig(closes[i])]).filter((b) => b[1] != null);
  let pv = fig(m.previousClose) ?? fig(m.chartPreviousClose);
  if (coin && bars.length) {
    const day = (m.regularMarketTime || bars[bars.length - 1][0]) - 86400;
    const before = bars.filter((b) => b[0] <= day);
    if (before.length) pv = before[before.length - 1][1];
    bars = bars.filter((b) => b[0] >= day);
  }
  if (!pv) return null;
  const step = Math.max(1, Math.ceil(bars.length / LINE)), c = bars.filter((_, i) => i % step === 0).map((b) => short(b[1]));
  if (c.length) c.push(short(p));
  return { p, pv, h: fig(m.regularMarketDayHigh), l: fig(m.regularMarketDayLow), t: m.regularMarketTime || null, v: fig(m.regularMarketVolume), c };
}

/* [time, open, high, low, close, volume] of each bar with prices. Yahoo ends the list with the last trade as a bar of
   its own, closer to the one before than a bar is long: it is part of that one (span: a bar's length in seconds). */
export function candlesOf(r, span) {
  const q = (r.indicators && r.indicators.quote && r.indicators.quote[0]) || {};
  const out = r.timestamp.map((t, i) => [t, q.open && q.open[i], q.high && q.high[i], q.low && q.low[i], q.close && q.close[i]].map((v, j) => (j ? (fig(v) == null ? null : short(v)) : v)).concat((q.volume && q.volume[i]) || 0))
    .filter((k) => k.every((v) => v != null));
  const z = out[out.length - 1], y = out[out.length - 2];
  if (span && y && z[0] - y[0] < (span < 86400 ? span : span * 0.95)) {
    out.pop();
    y[2] = Math.max(y[2], z[2]); y[3] = Math.min(y[3], z[3]); y[4] = z[4]; if (span >= 86400) y[5] = Math.max(y[5], z[5]);
  }
  return out;
}
