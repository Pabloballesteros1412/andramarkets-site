/* Andra Markets profile API: the proxy behind /profile/, and
   the site's live prices.

   A Cloudflare Worker between the static site and two data vendors, so their
   keys stay here (Worker secrets FINNHUB_API_KEY and FMP_API_KEY) and never
   reach the browser. Every answer is cut down to the fields the page draws
   and cached at the edge: fundamentals, peers, analysts and search for 24
   hours, news for 15 minutes, the price for 60 seconds. With the optional KV
   namespace STALE bound, the last good answer for each request is kept, and
   served (marked stale, with its date) when a vendor fails or the free
   plan's quota runs out.

   Routes (GET, JSON; an /api prefix is accepted too):
     /search?q=apple      Finnhub symbol search, US common stock only
     /quote?t=AAPL        Finnhub quote
     /news?t=AAPL         Finnhub company news, last 7 days
     /analysts?t=AAPL     Finnhub recommendation trends
     /peers?t=AAPL        Finnhub peers, each with its profile and metrics
     /fundamentals?t=AAPL FMP profile, statements and ratios (the last 5
                          years: the free plan's limit) with the company's
                          Finnhub metrics

     /spark /candles /find /movers /headlines
                          the live prices of the whole site, from Yahoo
                          Finance: markets.js

   Errors are JSON { error: { code, message, retryAfter? } } with code
   bad_request, not_found, busy (rate limit: retry later), plan (not in the
   vendor plan), upstream (vendor down) or config (a secret is missing). */

import { marketRoutes, marketArg, MARKET_TTL } from "./markets.js";

const FINNHUB = "https://finnhub.io/api/v1";
const FMP = "https://financialmodelingprep.com/stable";
const TTL = { search: 86400, quote: 60, news: 900, analysts: 86400, peers: 86400, fundamentals: 86400, ...MARKET_TTL };
const TICKER = /^[A-Z][A-Z0-9.-]{0,9}$/;
const MAX_PEERS = 5;
// FMP's free plan answers 402 to any statement asked with a limit above 5, so
// asking for 10 left every live profile without statements (Nov 2026).
const YEARS = 5;
// Edge-cache keys carry a version: bump it when answers change shape or
// content, so a day of cached answers from the old code is not served.
const CACHE_VERSION = "v2";
const HEAVY_ROUTES = new Set(["fundamentals", "peers"]);

// The page behind a shared place: its title, its description and its image (drawn by the leagues'
// Edge Function "league-card" for that player), and a move to the player's record on the site.
const LEAGUE_SITE = "https://andramarkets.com";
const LEAGUE_CARD = "https://dykflnzntjqfrkiickfl.supabase.co/functions/v1/league-card";
function leagueShare(handle, env) {
  const site = (env.LEAGUE_SITE || LEAGUE_SITE).replace(/\/$/, ""), to = `${site}/leagues/?p=${encodeURIComponent(handle)}`;
  const img = `${env.LEAGUE_CARD || LEAGUE_CARD}?u=${encodeURIComponent(handle)}`, title = `${handle} in the Andra Markets Leagues`;
  const desc = "Their place this week in the Andra Markets Leagues: one invented session of the market a day, scored against the market.";
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<meta name="description" content="${desc}"><meta name="robots" content="noindex">
<meta property="og:type" content="website"><meta property="og:site_name" content="Andra Markets"><meta property="og:title" content="${title}">
<meta property="og:description" content="${desc}"><meta property="og:url" content="${to}">
<meta property="og:image" content="${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${desc}"><meta name="twitter:image" content="${img}">
<meta http-equiv="refresh" content="0;url=${to}"><link rel="canonical" href="${to}"></head>
<body><p><a href="${to}">${title}</a></p></body></html>`;
  return new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300", "Content-Security-Policy": "default-src 'none'; img-src https:" } });
}

export default {
  async fetch(request, env, ctx) {
    // A shared place in the leagues (README, Leagues): a page for the preview a social network shows
    // of the link, which then sends the reader on to the Leagues page. Open to anyone.
    const share = request.method === "GET" && new URL(request.url).pathname.match(/^\/l\/([A-Za-z0-9_.]{3,20})\/?$/);
    if (share) return leagueShare(share[1], env);
    const origin = request.headers.get("Origin") || "";
    const cors = corsHeaders(origin, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    if (request.method !== "GET") return json({ error: { code: "bad_request", message: "GET only." } }, 405, cors);
    // Browsers send Origin on every cross-site fetch: only the site's own pages are served.
    if (!cors["Access-Control-Allow-Origin"] && !(env.ALLOW_NO_ORIGIN === "1" && !origin)) {
      return json({ error: { code: "bad_request", message: "Origin not allowed." } }, 403, {});
    }
    const url = new URL(request.url);
    const route = url.pathname.replace(/^\/api/, "").replace(/\/+$/, "") || "/";
    const handler = ROUTES[route];
    if (!handler) return json({ error: { code: "not_found", message: "No such route." } }, 404, cors);

    let arg;
    try {
      arg = route === "/find" || route === "/search" ? cleanQuery(url.searchParams.get("q")) : MARKET_TTL[route.slice(1)] ? marketArg(route, url.searchParams) : cleanTicker(url.searchParams.get("t"));
    } catch (e) {
      return json({ error: { code: "bad_request", message: e.message } }, 400, cors);
    }
    if (env.LIMITER) {
      const ip = request.headers.get("CF-Connecting-IP") || "anon";
      const { success } = await env.LIMITER.limit({ key: ip });
      if (!success) return json({ error: { code: "busy", message: "Too many requests. Try again in a minute.", retryAfter: 60 } }, 429, { ...cors, "Retry-After": "60" });
    }

    const name = route.slice(1);
    const key = `${name}:${arg}`;
    const cache = typeof caches !== "undefined" ? caches.default : null;
    const cacheReq = new Request(`https://profile-api.cache/${CACHE_VERSION}/${name}?k=${encodeURIComponent(arg)}`);
    if (cache) {
      const hit = await cache.match(cacheReq);
      if (hit) return withHeaders(hit, { ...cors, "X-Cache": "HIT" });
    }
    // A miss on the routes that fan out to many vendor calls (fundamentals: 6,
    // peers: up to 13) gets a second, stricter per-IP limit, so a script that
    // walks made-up tickers cannot spend the day's free quota for everyone.
    if (env.HEAVY && HEAVY_ROUTES.has(name)) {
      const ip = request.headers.get("CF-Connecting-IP") || "anon";
      const { success } = await env.HEAVY.limit({ key: ip });
      if (!success) return json({ error: { code: "busy", message: "Too many requests. Try again in a minute.", retryAfter: 60 } }, 429, { ...cors, "Retry-After": "60" });
    }

    try {
      const data = await handler(arg, env);
      const body = JSON.stringify({ ...data, asOf: new Date().toISOString() });
      const res = new Response(body, {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": `public, max-age=${Math.min(TTL[name], 300)}, s-maxage=${TTL[name]}` },
      });
      if (cache) ctx.waitUntil(cache.put(cacheReq, res.clone()));
      if (env.STALE && !MARKET_TTL[name]) ctx.waitUntil(env.STALE.put(key, body));
      return withHeaders(res, { ...cors, "X-Cache": "MISS" });
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(502, "upstream", "The data source did not answer.");
      // A vendor failure (not a bad ticker) falls back to the last good answer.
      if (env.STALE && err.code !== "not_found" && err.code !== "bad_request") {
        const old = await env.STALE.get(key);
        if (old) {
          return new Response(old.replace(/^\{/, `{"stale":true,"staleReason":${JSON.stringify(err.code)},`), {
            status: 200, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Cache": "STALE" },
          });
        }
      }
      const extra = err.retryAfter ? { "Retry-After": String(err.retryAfter) } : {};
      // An unknown ticker stays unknown: cache the 404 (an hour for the price,
      // a day for the rest), so asking again costs no vendor call.
      if (cache && err.code === "not_found") {
        const ttl = name === "quote" || MARKET_TTL[name] ? 3600 : 86400;
        const neg = json({ error: { code: err.code, message: err.message } }, 404, { "Cache-Control": `public, max-age=300, s-maxage=${ttl}` });
        ctx.waitUntil(cache.put(cacheReq, neg.clone()));
        return withHeaders(neg, { ...cors, "X-Cache": "MISS" });
      }
      return json({ error: { code: err.code, message: err.message, ...(err.retryAfter ? { retryAfter: err.retryAfter } : {}) } }, err.status, { ...cors, ...extra, "Cache-Control": "no-store" });
    }
  },
};

class ApiError extends Error {
  constructor(status, code, message, retryAfter) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

const markets = marketRoutes(ApiError);

const ROUTES = {
  "/spark": markets.spark,
  "/candles": markets.candles,
  "/find": markets.find,
  "/movers": markets.movers,
  "/headlines": markets.headlines,
  "/search": search,
  "/quote": quote,
  "/news": news,
  "/analysts": analysts,
  "/peers": peers,
  "/fundamentals": fundamentals,
};

/* ---- Routes ---- */

async function search(q, env) {
  const d = await finnhub("/search", { q, exchange: "US" }, env);
  const seen = new Set();
  const results = (d.result || [])
    .filter((r) => r.type === "Common Stock" && TICKER.test(r.symbol || "") && !r.symbol.includes("."))
    .filter((r) => !seen.has(r.symbol) && seen.add(r.symbol))
    .slice(0, 8)
    .map((r) => ({ t: r.symbol, name: titleCase(r.description || r.symbol) }));
  return { q, results };
}

async function quote(t, env) {
  const d = await finnhub("/quote", { symbol: t }, env);
  // Finnhub answers an unknown symbol with zeros rather than an error.
  if (!d || !num(d.c) || !d.t) throw new ApiError(404, "not_found", `No US-listed company trades as ${t}.`);
  return { t, price: d.c, change: num(d.d), changePct: num(d.dp), prevClose: num(d.pc), time: d.t };
}

async function news(t, env) {
  const to = new Date();
  const from = new Date(to.getTime() - 7 * 864e5);
  const d = await finnhub("/company-news", { symbol: t, from: ymd(from), to: ymd(to) }, env);
  const seen = new Set();
  const items = (Array.isArray(d) ? d : [])
    .filter((n) => n.headline && /^https?:\/\//.test(n.url || ""))
    .filter((n) => !seen.has(n.headline) && seen.add(n.headline))
    .sort((a, b) => b.datetime - a.datetime)
    .slice(0, 8)
    .map((n) => ({ title: n.headline, source: n.source || "", url: n.url, time: n.datetime }));
  return { t, items };
}

async function analysts(t, env) {
  const d = await finnhub("/stock/recommendation", { symbol: t }, env);
  const rows = (Array.isArray(d) ? d : []).sort((a, b) => (a.period < b.period ? 1 : -1)).slice(0, 4)
    .map((r) => ({ period: /^\d{4}-\d{2}(-\d{2})?$/.test(r.period || "") ? r.period : "", strongBuy: num(r.strongBuy) || 0, buy: num(r.buy) || 0, hold: num(r.hold) || 0, sell: num(r.sell) || 0, strongSell: num(r.strongSell) || 0 }));
  return { t, months: rows };
}

async function peers(t, env) {
  const list = await finnhub("/stock/peers", { symbol: t }, env);
  const others = (Array.isArray(list) ? list : []).filter((p) => p !== t && TICKER.test(p) && !p.includes(".")).slice(0, MAX_PEERS);
  const rows = await Promise.all([t, ...others].map(async (p) => {
    try {
      const [prof, met] = await Promise.all([finnhub("/stock/profile2", { symbol: p }, env), finnhubMetric(p, env)]);
      return { t: p, name: prof && prof.name ? prof.name : p, ...peerMetrics(met && met.metric) };
    } catch (e) {
      if (e instanceof ApiError && e.code === "busy") throw e;
      return null;
    }
  }));
  return { t, peers: rows.filter(Boolean) };
}

async function fundamentals(t, env) {
  const fmpCall = (path, extra) => fmp(path, { symbol: t, ...extra }, env).catch((e) => e);
  // The profile first: a made-up ticker then costs one FMP call, not five.
  const profile = await fmpCall("/profile");
  const p = Array.isArray(profile) ? profile[0] : null;
  if (!p) {
    // No profile: a bad ticker, or the vendor failed. Pass the vendor's error on.
    if (profile instanceof ApiError && profile.code !== "not_found") throw profile;
    throw new ApiError(404, "not_found", `No US-listed company trades as ${t}.`);
  }
  const [income, balance, cash, ratios, metric] = await Promise.all([
    fmpCall("/income-statement", { period: "annual", limit: YEARS }),
    fmpCall("/balance-sheet-statement", { period: "annual", limit: YEARS }),
    fmpCall("/cash-flow-statement", { period: "annual", limit: YEARS }),
    fmpCall("/ratios", { period: "annual", limit: YEARS }),
    finnhubMetric(t, env).catch((e) => e),
  ]);
  const years = mergeYears(list(income), list(balance), list(cash), list(ratios));
  const missing = [["income", income], ["balance", balance], ["cash", cash], ["ratios", ratios], ["metrics", metric]]
    .filter(([, v]) => v instanceof Error || (Array.isArray(v) && !v.length)).map(([k]) => k);
  return {
    t,
    profile: {
      name: p.companyName || t,
      exchange: p.exchange || p.exchangeShortName || "",
      currency: p.currency || "USD",
      sector: p.sector || "",
      industry: p.industry || "",
      ceo: p.ceo || "",
      employees: num(p.fullTimeEmployees),
      city: [p.city, p.state].filter(Boolean).map(titleCase).join(", "),
      ipoDate: p.ipoDate || "",
      website: /^https?:\/\//.test(p.website || "") ? p.website : "",
      description: firstSentences(p.description || "", 3),
      marketCap: num(p.marketCap ?? p.mktCap),
      beta: num(p.beta),
      lastDividend: num(p.lastDividend ?? p.lastDiv),
    },
    metrics: metric instanceof Error ? null : selfMetrics(metric && metric.metric),
    years,
    missing,
  };
}

/* ---- Shaping ---- */

function list(v) {
  return Array.isArray(v) ? v : [];
}

// One row per fiscal year, oldest first, joining the statements on the year.
function mergeYears(income, balance, cash, ratios) {
  const fy = (r) => String(r.fiscalYear || r.calendarYear || (r.date || "").slice(0, 4));
  const by = (rows) => Object.fromEntries(rows.map((r) => [fy(r), r]));
  const B = by(balance), C = by(cash), R = by(ratios);
  return income.map((i) => {
    const y = fy(i), b = B[y] || {}, c = C[y] || {}, r = R[y] || {};
    return {
      fy: y,
      end: i.date || "",
      revenue: num(i.revenue),
      grossProfit: num(i.grossProfit),
      operatingIncome: num(i.operatingIncome),
      netIncome: num(i.netIncome),
      ebitda: num(i.ebitda),
      eps: num(i.epsDiluted ?? i.epsdiluted),
      cash: num(b.cashAndShortTermInvestments ?? b.cashAndCashEquivalents),
      debt: num(b.totalDebt),
      netDebt: num(b.netDebt),
      equity: num(b.totalStockholdersEquity),
      assets: num(b.totalAssets),
      operatingCashFlow: num(c.operatingCashFlow ?? c.netCashProvidedByOperatingActivities),
      capex: num(c.capitalExpenditure),
      freeCashFlow: num(c.freeCashFlow),
      dividends: num(c.commonDividendsPaid ?? c.dividendsPaid),
      buybacks: num(c.commonStockRepurchased),
      pe: num(r.priceToEarningsRatio ?? r.priceEarningsRatio),
      ps: num(r.priceToSalesRatio),
      pb: num(r.priceToBookRatio),
      evEbitda: num(r.enterpriseValueMultiple),
      pfcf: num(r.priceToFreeCashFlowRatio ?? r.priceToFreeCashFlowsRatio),
    };
  }).filter((y) => y.revenue != null).sort((a, b) => (a.fy < b.fy ? -1 : 1));
}

// Finnhub's metric names vary between companies; take the first present.
function pick(m, keys) {
  if (!m) return null;
  for (const k of keys) if (m[k] != null && Number.isFinite(+m[k])) return +m[k];
  return null;
}

function peerMetrics(m) {
  return {
    marketCap: mul(pick(m, ["marketCapitalization"]), 1e6),
    revenueGrowth: pick(m, ["revenueGrowthTTMYoy", "revenueGrowthQuarterlyYoy"]),
    operatingMargin: pick(m, ["operatingMarginTTM", "operatingMarginAnnual"]),
    pe: pick(m, ["peTTM", "peExclExtraTTM", "peBasicExclExtraTTM", "peInclExtraTTM"]),
    evEbitda: pick(m, ["evEbitdaTTM", "enterpriseValueEbitdaTTM", "currentEv/ebitdaTTM"]),
    ps: pick(m, ["psTTM", "priceToSalesTTM"]),
    pb: pick(m, ["pbQuarterly", "pbAnnual", "ptbvQuarterly"]),
    fcfYield: inv(pick(m, ["pfcfShareTTM", "pfcfShareAnnual"])),
  };
}

function selfMetrics(m) {
  if (!m) return null;
  return {
    ...peerMetrics(m),
    eps: pick(m, ["epsTTM", "epsInclExtraItemsTTM", "epsExclExtraItemsTTM", "epsBasicExclExtraItemsTTM"]),
    high52: pick(m, ["52WeekHigh"]),
    low52: pick(m, ["52WeekLow"]),
    beta: pick(m, ["beta"]),
    dividendYield: pick(m, ["currentDividendYieldTTM", "dividendYieldIndicatedAnnual"]),
    dividendPerShare: pick(m, ["dividendPerShareTTM", "dividendsPerShareTTM", "dividendPerShareAnnual"]),
  };
}

/* ---- Vendors ---- */

async function finnhub(path, params, env, parse) {
  if (!env.FINNHUB_API_KEY) throw new ApiError(500, "config", "The price service is not configured.");
  return vendor(`${FINNHUB}${path}?${qs(params)}`, { "X-Finnhub-Token": env.FINNHUB_API_KEY }, parse);
}

// Finnhub's metric=all answer is 50 to 250 KB, nearly all of it the "series"
// history no page draws. Parsing it whole took about 9 ms of CPU for the six
// on a peers request, against the free plan's 10 ms a request: past that,
// Cloudflare cuts the Worker off with its own error page, which has no CORS
// header, so the page could only say "the connection failed" (MSTR, Nov 2026).
// The flat "metric" object comes first and is about 3.5 KB: parse only that.
async function finnhubMetric(symbol, env) {
  return finnhub("/stock/metric", { symbol, metric: "all" }, env, metricOnly);
}

function metricOnly(text) {
  const start = text.indexOf('"metric":{');
  if (start !== -1) {
    // The object holds numbers and dates only, so its first "}" closes it.
    // Anything else fails to parse and falls back to the whole answer.
    try {
      return { metric: JSON.parse(text.slice(start + 9, text.indexOf("}", start) + 1)) };
    } catch (e) { /* fall through */ }
  }
  return JSON.parse(text);
}

async function fmp(path, params, env) {
  if (!env.FMP_API_KEY) throw new ApiError(500, "config", "The fundamentals service is not configured.");
  const d = await vendor(`${FMP}${path}?${qs({ ...params, apikey: env.FMP_API_KEY })}`, {});
  // FMP reports plan limits and bad keys as a 200 with an error message.
  if (d && !Array.isArray(d) && (d["Error Message"] || d.error || d.message)) {
    const msg = String(d["Error Message"] || d.error || d.message);
    // "Limit Reach": the day's calls are spent. (Its plan errors also name
    // "limit", as in "the values for 'limit' must be between 0 and 5".)
    if (/limit reach/i.test(msg)) throw new ApiError(503, "busy", "Today's free data allowance is used up. Try again tomorrow.", 3600);
    throw new ApiError(502, "plan", "This figure is not in the current data plan.");
  }
  return d;
}

async function vendor(url, headers, parse = JSON.parse) {
  let res;
  try {
    res = await fetch(url, { headers: { Accept: "application/json", ...headers }, cf: { cacheTtl: 0 } });
  } catch (e) {
    throw new ApiError(502, "upstream", "The data source did not answer.");
  }
  if (res.status === 429) throw new ApiError(503, "busy", "The data source is busy. Try again in a minute.", 60);
  if (res.status === 401 || res.status === 402 || res.status === 403) throw new ApiError(502, "plan", "This figure is not in the current data plan.");
  if (res.status === 404) throw new ApiError(404, "not_found", "Not found.");
  if (!res.ok) throw new ApiError(502, "upstream", "The data source did not answer.");
  try {
    return parse(await res.text());
  } catch (e) {
    throw new ApiError(502, "upstream", "The data source sent an unreadable answer.");
  }
}

/* ---- Helpers ---- */

function corsHeaders(origin, env) {
  const allowed = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const base = { "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Max-Age": "86400", Vary: "Origin", "X-Content-Type-Options": "nosniff" };
  if (origin && allowed.includes(origin)) return { ...base, "Access-Control-Allow-Origin": origin };
  return base;
}

function cleanTicker(t) {
  const s = String(t || "").trim().toUpperCase();
  if (!TICKER.test(s)) throw new Error("Give a ticker such as AAPL.");
  return s;
}

function cleanQuery(q) {
  const s = String(q || "").trim().replace(/\s+/g, " ");
  if (!s || s.length > 40 || !/^[\p{L}\p{N} .&'-]+$/u.test(s)) throw new Error("Search with a ticker or a company name.");
  return s.toLowerCase();
}

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", ...headers } });
}

function withHeaders(res, headers) {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(headers)) out.headers.set(k, v);
  return out;
}

function qs(params) {
  return Object.entries(params).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
}

function num(v) {
  if (v === null || v === undefined || v === "") return null;
  const n = +v;
  return Number.isFinite(n) ? n : null;
}

function mul(v, k) {
  return v == null ? null : v * k;
}

function inv(v) {
  return v ? 100 / v : null;
}

function ymd(d) {
  return d.toISOString().slice(0, 10);
}

function titleCase(s) {
  // Vendors send names in capitals ("APPLE INC"). Words with no vowel or with
  // an ampersand stay in capitals (AT&T, NVR); the rest take a capital first letter.
  if (s !== s.toUpperCase()) return s;
  return s.split(" ").map((w) => (/&/.test(w) || !/[AEIOUY]/.test(w) ? w : w.charAt(0) + w.slice(1).toLowerCase())).join(" ");
}

function firstSentences(text, n) {
  const parts = text.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+(\s|$)/g);
  if (!parts) return text.slice(0, 600);
  return parts.slice(0, n).join("").trim();
}

export const _test = { mergeYears, peerMetrics, selfMetrics, metricOnly, cleanTicker, cleanQuery, titleCase, firstSentences, corsHeaders, TTL, YEARS };
