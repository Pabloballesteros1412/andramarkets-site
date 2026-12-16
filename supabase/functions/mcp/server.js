/* Andra Markets MCP server: the core of the Edge Function "mcp" (README, MCP server).

   A Model Context Protocol server over Streamable HTTP, stateless and read-only, with no sign-in:
   anyone adds its address to an assistant (Claude, ChatGPT, Cursor...) and asks about what Andra
   Markets publishes. It keeps no data of its own. Every answer is read, and kept in memory for a few
   minutes, from one of two places that are already public:

     the repository (raw.githubusercontent.com, branch main): the close notes, the research index and
       each report's text (data/reports/text, written by tools/report_text.py), the filings the Filing
       Analyzer has read (data/filings), Interview Prep, Break into Wall Street, its technical topics and the recruiting calendar;
     the live site (andramarkets.com): the header's search index, the calendar's rows, the JSON that
       Fed & Rates, Central banks and Recession watch carry in their pages, and each Hedge Fund Data
       screen's data.js.

   It also hands on what the site's pages show from Yahoo Finance (owner, 13 Dec 2026): the nine
   dashboards, the company pages' figures, World markets, the FX table and the calendar's earnings
   estimates and results, each as the page carries it (end of day, with its date), and the crypto
   pages' figures (CoinGecko, Coin Metrics, Deribit). Still not here:
   live quotes, news and analysts (the profile API's Finnhub and FMP keys are for the site's own pages
   and their free quota), and TradingView's widgets, which give the site no data to pass on.

   Plain JavaScript on web APIs only (fetch, Request, Response), so the same file runs in Deno (the
   Edge Function, index.ts) and in Node (test/server.test.js). */

export const SITE = "https://andramarkets.com";
export const REPO = "https://raw.githubusercontent.com/pabloballesteros1412/andramarkets-site/main/data";
const VERSION = "1.0.0";
const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const TTL = 600e3;           // ten minutes: the site rebuilds every 15 minutes in US hours at most
const MAX_CACHED = 120;      // sources kept in memory at once
const MAX_BODY = 64 * 1024;  // a tool call is a few hundred bytes
const MAX_TEXT = 60000;      // the most one answer may weigh, so a reply never floods the reader's context

// ---------- reading the sources ----------

const cache = new Map();

/** One source, read once and kept for TTL. A failed read is not kept; the last good copy is served
    in its place (marked by nothing: the figures carry their own dates). */
async function cached(key, load) {
  const hit = cache.get(key), now = Date.now();
  if (hit && now - hit.at < TTL) return hit.value;
  try {
    const value = await load();
    cache.delete(key);
    cache.set(key, { at: now, value });
    // 3,000 company pages could be asked for one by one: only the newest answers are kept
    while (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value);
    return value;
  } catch (e) {
    if (hit) return hit.value;
    throw e;
  }
}

export function clearCache() { cache.clear(); }

class ToolError extends Error {}

async function get(ctx, url) {
  let r;
  try { r = await ctx.fetch(url, { headers: { "User-Agent": "andra-mcp" } }); } catch (_) { throw new ToolError("The source could not be reached. Try again in a minute."); }
  if (r.status === 404) throw new ToolError("Not found.");
  if (!r.ok) throw new ToolError("The source did not answer (" + r.status + "). Try again in a minute.");
  return r;
}
const repoText = (ctx, path) => cached("text:" + path, async () => (await get(ctx, REPO + "/" + path)).text());
const repoJson = (ctx, path) => cached("repo:" + path, async () => (await get(ctx, REPO + "/" + path)).json());
const siteText = (ctx, path) => cached("site:" + path, async () => (await get(ctx, SITE + "/" + path)).text());

/** The JSON a page carries in <script type="application/json" id="..."> */
async function pageJson(ctx, path, id) {
  return cached("json:" + path + "#" + id, async () => {
    const html = await (await get(ctx, SITE + "/" + path)).text();
    const m = new RegExp('<script type="application/json" id="' + id + '">([\\s\\S]*?)</script>').exec(html);
    if (!m) throw new ToolError("This section is being rebuilt. Try again in a few minutes.");
    return JSON.parse(m[1]);
  });
}

/** A Hedge Fund Data screen's figures: hedge-fund-data/<slug>/data.js is `window.HFDATA={...}`.
    `until` stops the read at a key (ships: the live vessel positions, megabytes that no tool uses). */
async function hfData(ctx, slug, until) {
  return cached("hf:" + slug, async () => {
    const r = await get(ctx, SITE + "/hedge-fund-data/" + slug + "/data.js");
    let text = "";
    if (until && r.body) {
      const reader = r.body.getReader(), dec = new TextDecoder();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        text += dec.decode(value, { stream: true });
        const cut = text.indexOf(until);
        if (cut > 0) { text = text.slice(0, cut) + "}"; try { await reader.cancel(); } catch (_) { /* already closed */ } break; }
      }
    } else text = await r.text();
    const start = text.indexOf("{");
    if (start < 0) throw new ToolError("This data set is being rebuilt. Try again in a few minutes.");
    return JSON.parse(text.slice(start).replace(/;\s*$/, ""));
  });
}

/** The header's search index: `window.ANDRA_SEARCH=[{g:"..",t:"..",m:"..",u:"..",k:".."},...]`,
    a JavaScript literal as the deploy's minifier leaves it: bare keys, and \xE9 where JSON wants \u00E9. */
async function searchIndex(ctx) {
  return cached("search", async () => {
    const js = await (await get(ctx, SITE + "/assets/search-index.js")).text();
    const a = js.indexOf("["), b = js.lastIndexOf("]");
    return JSON.parse(js.slice(a, b + 1).replace(/([{,])([a-z]):"/g, '$1"$2":"').replace(/\\x([0-9A-Fa-f]{2})/g, "\\u00$1"));
  });
}

// ---------- small helpers ----------

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " ", middot: "·", minus: "−", ndash: "–", mdash: "—" };
const text = (html) => String(html || "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ")
  .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m))
  .replace(/\s+/g, " ").trim();
const attr = (tag, name) => (new RegExp(name + '="([^"]*)"').exec(tag) || [])[1] || null;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v) => typeof v === "string" ? v.trim().slice(0, 200) : "";
const words = (q) => str(q).toLowerCase().split(/\s+/).filter(Boolean);
const has = (hay, q) => { const h = String(hay).toLowerCase(); return words(q).every((w) => h.includes(w)); };
function int(v, dflt, min, max) { const n = Math.round(Number(v)); return Number.isFinite(n) && v !== null && v !== "" && v !== undefined ? Math.min(max, Math.max(min, n)) : dflt; }
function date(v, name) {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string" || !DATE.test(v)) throw new ToolError(name + " must be a date as YYYY-MM-DD.");
  return v;
}
function oneOf(v, name, list) {
  if (v === undefined || v === null || v === "") return null;
  if (!list.includes(v)) throw new ToolError(name + " must be one of: " + list.join(", ") + ".");
  return v;
}
const last = (a) => a[a.length - 1];
const tail = (a, n) => n > 0 ? a.slice(-n) : [];
/** The latest value of a dated series, with the value about `back` observations before it. */
function latest(dates, values, n) {
  let i = values.length - 1;
  while (i >= 0 && values[i] === null) i--;
  if (i < 0) return null;
  const out = { date: dates[i], value: values[i] };
  if (n > 0) out.history = dates.slice(Math.max(0, i - n + 1), i + 1).map((d, j) => [d, values[Math.max(0, i - n + 1) + j]]);
  return out;
}

// ---------- the tools ----------

const SECTIONS = ["Close notes", "Reports", "Pages", "Dashboards", "Companies"];

async function searchSite(a, ctx) {
  const q = str(a.query);
  if (!q) throw new ToolError("query is required.");
  const section = oneOf(a.section, "section", SECTIONS), limit = int(a.limit, 10, 1, 50);
  const idx = await searchIndex(ctx);
  const scored = [];
  for (const e of idx) {
    if (section && e.g !== section) continue;
    const title = (e.t + " " + (e.m || "")).toLowerCase(), all = title + " " + (e.k || "").toLowerCase();
    const ws = words(q);
    if (!ws.every((w) => all.includes(w))) continue;
    scored.push([ws.filter((w) => title.includes(w)).length, e]);
  }
  scored.sort((x, y) => y[0] - x[0]);
  return {
    query: q, total: scored.length,
    results: scored.slice(0, limit).map(([, e]) => ({ section: e.g, title: e.t, detail: e.m || null, url: SITE + "/" + e.u })),
  };
}

async function noteList(ctx) {
  const idx = await searchIndex(ctx);
  return idx.filter((e) => e.g === "Close notes").map((e) => ({ date: (/(\d{4}-\d{2}-\d{2})/.exec(e.u) || [])[1], headline: e.t, url: SITE + "/" + e.u }))
    .filter((n) => n.date).sort((x, y) => (x.date < y.date ? 1 : -1));
}

async function listCloseNotes(a, ctx) {
  const from = date(a.from, "from"), to = date(a.to, "to"), limit = int(a.limit, 10, 1, 100);
  const all = (await noteList(ctx)).filter((n) => (!from || n.date >= from) && (!to || n.date <= to));
  return { total: all.length, notes: all.slice(0, limit) };
}

const NOTE_SECTIONS = ["equities", "rates", "credit", "fx", "commodities", "volatility", "digital", "international", "correlation"];

async function getCloseNote(a, ctx) {
  let day = date(a.date, "date");
  const list = await noteList(ctx);
  if (!day) { if (!list.length) throw new ToolError("No close note is published yet."); day = list[0].date; }
  // Only notes the site lists are handed out: a file in the repository may be a draft.
  const listed = list.find((n) => n.date === day);
  if (!listed) {
    const before = list.find((n) => n.date < day);
    throw new ToolError("No close note for " + day + " (notes are published per US trading day)." + (before ? " The one before it is " + before.date + "." : ""));
  }
  const d = await repoJson(ctx, "notes/" + day + ".json");
  if (d.published === false) throw new ToolError("No close note for " + day + ".");
  const n = d.note || {}, ch = d.charts || {};
  const out = { date: d.date, edition: d.edition, url: listed.url, headline: n.headline, standfirst: n.standfirst, takeaways: n.takeaways, desk_view: n.desk_view, watching: n.watching, sections: {} };
  for (const k of NOTE_SECTIONS) if (n[k]) out.sections[k] = n[k];
  if (d.closes) out.closes = Object.fromEntries(Object.entries(d.closes).map(([k, v]) => [k, { last: v.last, change: v.chg, unit: k === "ust10y" ? "bp" : "%" }]));
  if (ch.movers) out.sp500_movers = { leaders: ch.movers.leaders, laggards: ch.movers.laggards };
  if (ch.risk) out.risk_appetite = ch.risk;
  if (ch.breadth) out.breadth = ch.breadth;
  return out;
}

async function listResearch(a, ctx) {
  const type = oneOf(a.type, "type", ["research", "weekly"]), tag = oneOf(a.tag, "tag", ["equities", "macro", "rates", "fx", "credit", "commodities"]);
  const from = date(a.from, "from"), to = date(a.to, "to"), limit = int(a.limit, 15, 1, 100), q = str(a.query);
  const all = ((await repoJson(ctx, "reports/index.json")).reports || [])
    .filter((r) => r.published !== false && (!type || r.type === type) && (!tag || (r.tags || []).includes(tag)) && (!from || r.date >= from) && (!to || r.date <= to) && (!q || has(r.title + " " + r.summary, q)))
    .sort((x, y) => (x.date < y.date ? 1 : -1));
  return {
    total: all.length,
    reports: all.slice(0, limit).map((r) => ({ title: r.title, date: r.date, type: r.type === "weekly" ? "weekly market review" : "research", slug: r.slug, summary: r.summary, tags: r.tags, pages: r.pages, pdf: SITE + "/research/pdf/" + r.slug + ".pdf" })),
    library: SITE + "/research/",
    read: "get_research_report with a report's slug reads its full text.",
  };
}

const PART = 40000;   // a report or a run of pages is handed out this many characters at a time

async function getResearchReport(a, ctx) {
  const slug = str(a.slug).toLowerCase(), offset = int(a.offset, 0, 0, 5e6);
  if (!slug) throw new ToolError("Give the report's slug, as list_research returns it.");
  // Only reports the index lists as published are handed out, and the slug is never used as a path unless it is one of them.
  const r = ((await repoJson(ctx, "reports/index.json")).reports || []).find((x) => x.slug === slug && x.published !== false);
  if (!r) throw new ToolError("No report has that slug. Use list_research to find one.");
  const pdf = SITE + "/research/pdf/" + r.slug + ".pdf";
  let all;
  try { all = await repoText(ctx, "reports/text/" + r.slug + ".txt"); } catch (e) {
    if (e instanceof ToolError && e.message === "Not found.") throw new ToolError("The text of this report is not ready yet. Its summary: " + r.summary + " Its PDF: " + pdf);
    throw e;
  }
  const text = all.slice(offset, offset + PART), next = offset + text.length;
  const out = { title: r.title, date: r.date, type: r.type === "weekly" ? "weekly market review" : "research", summary: r.summary, tags: r.tags, pages: r.pages, pdf, characters: all.length, offset, text };
  if (next < all.length) { out.next_offset = next; out.more = "There is more: call again with this slug and offset " + next + "."; }
  return out;
}

// The Filing Analyzer's reading of SEC filings: for each one a brief, its findings with the phrase and the page they
// come from, and the filing's own pages.
const FORMS_NOTE = "10-K and 10-Q for companies, 13F-HR for funds, and whatever else the Analyzer has read";
const filingsIndex = async (ctx) => ((await repoJson(ctx, "filings/index.json")).entities || []);
const filingUrl = (t) => SITE + "/analyzer/?t=" + encodeURIComponent(t);

async function listFilings(a, ctx) {
  const kind = oneOf(a.kind, "kind", ["company", "fund"]), q = str(a.query), form = str(a.form).toUpperCase();
  const from = date(a.from, "from"), to = date(a.to, "to"), limit = int(a.limit, 20, 1, 100);
  const all = [];
  for (const e of await filingsIndex(ctx)) {
    if ((kind && (e.kind === "fund" ? "fund" : "company") !== kind) || (q && !has(e.ticker + " " + e.name, q))) continue;
    for (const f of e.filings || []) {
      if ((form && String(f.form).toUpperCase() !== form) || (from && f.filed < from) || (to && f.filed > to)) continue;
      all.push({ ticker: e.ticker, name: e.name, kind: e.kind === "fund" ? "fund" : "company", form: f.form, period: f.period, filed: f.filed, accession: f.accession, findings: f.findings, url: filingUrl(e.ticker) });
    }
  }
  all.sort((x, y) => (x.filed < y.filed ? 1 : x.filed > y.filed ? -1 : x.ticker < y.ticker ? -1 : 1));
  return { total: all.length, filings: all.slice(0, limit), read: "get_filing with a ticker (and an accession, when an entity has several) reads the brief, the findings and, with pages, the filing's own text." };
}

async function getFiling(a, ctx) {
  const t = str(a.ticker).toUpperCase(), acc = str(a.accession), pages = str(a.pages);
  if (!t) throw new ToolError("Give a ticker, as list_filings returns it.");
  const e = (await filingsIndex(ctx)).find((x) => String(x.ticker).toUpperCase() === t);
  if (!e || !(e.filings || []).length) throw new ToolError("The Filing Analyzer has read no filing for " + t + ". Use list_filings to see which it has.");
  const sorted = [...e.filings].sort((x, y) => (x.filed < y.filed ? 1 : -1)), f = acc ? sorted.find((x) => x.accession === acc) : sorted[0];
  if (!f) throw new ToolError("No filing of " + t + " has that accession. It has: " + sorted.map((x) => x.accession + " (" + x.form + ", filed " + x.filed + ")").join(", ") + ".");
  // The path comes from the index, never from the caller. Only what is handed out is kept in memory, not the whole file.
  const d = await cached("filing:" + f.file, async () => {
    const j = await (await get(ctx, REPO + "/filings/" + f.file)).json();
    return { url: j.url, pages_total: j.pages_total, sections: j.sections || {}, brief: j.brief || [], note: j.note || null,
      findings: (j.findings || []).map((x) => ({ value: x.value, label: x.label, category: x.category, reads: x.kind, phrase: x.phrase, section: (j.sections || {})[x.section] || x.section, page: x.page })),
      pages: (j.pages || []).map((p) => ({ label: String(p.label ?? p.n), text: (p.blocks || []).map((b) => b.t).filter(Boolean).join("\n") })) };
  });
  const out = { ticker: e.ticker, name: e.name, kind: e.kind === "fund" ? "fund" : "company", form: f.form, period: f.period, filed: f.filed, accession: f.accession, url: filingUrl(e.ticker), sec: d.url, pages_total: d.pages_total || d.pages.length };
  if (sorted.length > 1) out.other_filings = sorted.filter((x) => x !== f).map((x) => ({ form: x.form, period: x.period, filed: x.filed, accession: x.accession }));
  if (!pages) {
    out.brief = d.brief; out.findings = d.findings; out.sections = Object.values(d.sections);
    if (d.note) out.note = d.note;
    if (d.pages.length) out.read_pages = "Pass pages (for example \"12-15\") to read the filing's own text, a few pages at a time.";
    return out;
  }
  const m = /^(\d{1,4})(?:\s*-\s*(\d{1,4}))?$/.exec(pages);
  if (!m) throw new ToolError("pages is one page or a range by position, for example \"12\" or \"12-15\".");
  const first = +m[1], lastP = Math.min(+(m[2] || m[1]), d.pages.length);
  if (!d.pages.length) throw new ToolError("The pages of this filing are not kept. It is at the SEC: " + d.url);
  if (first < 1 || first > d.pages.length || lastP < first) throw new ToolError("This filing has pages 1 to " + d.pages.length + ".");
  out.pages = []; let size = 0;
  for (let i = first; i <= lastP; i++) {
    const p = d.pages[i - 1];
    if (size + p.text.length > PART && out.pages.length) { out.more = "These are pages " + first + " to " + (i - 1) + ". Ask for pages " + i + "-" + lastP + " to read on."; break; }
    out.pages.push({ page: i, label: p.label, text: p.text.slice(0, PART) }); size += p.text.length;
  }
  return out;
}

const REGIONS = ["US", "Euro area", "UK", "Japan", "China", "India"], KINDS = ["macro", "market", "earnings"];

async function calendarRows(ctx) {
  return cached("calendar", async () => {
    const html = await (await get(ctx, SITE + "/calendar/")).text();
    const rows = [], updated = text((/<p class="note__meta">([\s\S]*?)<\/p>/.exec(html) || [])[1]);
    for (const panel of html.split('<section class="cw__panel"').slice(1)) {
      const day = attr(panel.slice(0, 200), "data-day");
      for (const li of panel.match(/<li class="cw__row[\s\S]*?<\/li>/g) || []) {
        const head = li.slice(0, li.indexOf(">") + 1), kind = attr(head, "data-kind");
        const title = /<p class="cw__title">([\s\S]*?)<\/p>/.exec(li), sub = text((/<p class="cw__sub">([\s\S]*?)<\/p>/.exec(li) || [])[1]).split(" · ");
        const time = /<div class="cw__time">([\s\S]*?)<\/div>/.exec(li), stamp = time && /datetime="([^"]+)"/.exec(time[1]);
        const row = { date: day, time_new_york: time ? text(time[1].replace(/<small>[\s\S]*?<\/small>/, "")) : null, time_utc: stamp ? stamp[1] : null, title: title ? text(title[1]) : "", region: attr(head, "data-region"), kind, importance: attr(head, "data-imp"), source: sub.slice(2).join(" · ") || null, link: title ? attr(title[1], "href") : null };
        for (const f of li.match(/<div class="cw__fig">[\s\S]*?<\/div>/g) || []) {
          const label = text((/<span>([\s\S]*?)<\/span>/.exec(f) || [])[1]).toLowerCase(), value = text(f.replace(/<span>[\s\S]*?<\/span>/, ""));
          if (label && value) row[label] = value;
        }
        // An earnings row: the share price's move on the first full session after the report
        const react = /<span class="cl__react">([\s\S]*?)<\/span>\s*<\/span>/.exec(li);
        if (react) row.first_session = text(react[1].replace(/<span class="cl__rlabel">[\s\S]*?<\/span>/, ""));
        rows.push(row);
      }
    }
    return { updated, rows };
  });
}

async function getCalendar(a, ctx) {
  const from = date(a.from, "from"), to = date(a.to, "to"), region = oneOf(a.region, "region", REGIONS), kind = oneOf(a.kind, "kind", KINDS);
  const imp = oneOf(a.importance, "importance", ["High", "Medium"]), limit = int(a.limit, 40, 1, 200), q = str(a.query);
  const { updated, rows } = await calendarRows(ctx);
  // Company reports are most of the rows: they are left out unless asked for by kind or by name.
  const all = rows.filter((r) => (kind ? r.kind === kind : q ? true : r.kind !== "earnings") && (!from || r.date >= from) && (!to || r.date <= to) && (!region || r.region === region) && (!imp || r.importance === imp) && (!q || has(r.title, q)));
  return {
    note: updated.replace(/\s*Times in New York and Madrid\.?/, "") + " Times are New York time. The calendar covers about five weeks around today. Earnings estimates and results are Yahoo Finance's." + (kind || q ? "" : " Company earnings are left out: ask with kind \"earnings\" or a company name in query."),
    covers: rows.length ? { from: rows[0].date, to: last(rows).date } : null, total: all.length, events: all.slice(0, limit), url: SITE + "/calendar/",
  };
}

async function getFedRates(a, ctx) {
  const n = int(a.history, 0, 0, 260), d = await pageJson(ctx, "fed-rates/", "fr-data");
  const out = { url: SITE + "/fed-rates/", sources: "US Treasury and FRED (curve, spreads, macro, real yields); the implied path is an Andra Markets calculation from CBOT fed funds futures, delayed." };
  if (d.curve) out.treasury_curve = { unit: "% yield", tenors: d.curve.tenors, dates: d.curve.dates, curves: d.curve.curves };
  if (d.path) out.implied_fed_funds_path = { unit: "% effective rate implied after each FOMC meeting", meetings: d.path.meetings, now: d.path.now, before: d.path.ago, before_label: d.path.ago_label, current_effective_rate: d.path.ref };
  for (const [key, name, unit] of [["spreads", "curve_spreads", "percentage points: 0.14 is 14bp; below zero is an inverted curve"], ["macro", "fed_funds_and_macro", "%; CPI and core PCE are the rise on a year before"], ["real", "real_yields_and_breakevens", "%"]]) {
    const s = d[key];
    if (!s || !s.series) continue;
    out[name] = { unit };
    out[name].series = s.series.map((x) => ({ ...Object.fromEntries(Object.entries(x).filter(([, v]) => !Array.isArray(v))), ...latest(s.dates, Object.values(x).find(Array.isArray) || [], n) }));
  }
  return out;
}

async function getCentralBanks(a, ctx) {
  const n = int(a.history, 3, 0, 30), d = await pageJson(ctx, "central-banks/", "cb-data");
  return {
    url: SITE + "/central-banks/", note: "Policy rates in %, from each central bank. recent_changes are [date, rate] from the day each rate took effect. Next meetings are in get_calendar.",
    banks: (d.banks || []).map((b) => {
      const o = { bank: b.name, rate: b.label, as_of: b.asof, current: last(b.steps)[1], since: last(b.steps)[0], recent_changes: tail(b.steps, n + 1) };
      if (b.lower) o.lower_bound = last(b.lower)[1];
      return o;
    }),
  };
}

const RW = {
  curve: ["10-year minus 3-month Treasury spread", "bp; below zero is an inverted curve"],
  sahm: ["Sahm rule", "percentage points; 0.50 or more has marked the start of every US recession since 1970"],
  claims: ["Initial jobless claims", "thousands a week"],
  baa: ["Baa corporate spread over the 10-year Treasury", "bp"],
  nfci: ["Chicago Fed National Financial Conditions Index", "above zero is tighter than average"],
};

async function getRecessionWatch(a, ctx) {
  const n = int(a.history, 0, 0, 260), d = await pageJson(ctx, "recession-watch/", "rw-data");
  const out = { url: SITE + "/recession-watch/", source: "FRED; recessions as dated by the NBER.", indicators: [] };
  for (const [k, [name, unit]] of Object.entries(RW)) {
    const s = d[k];
    if (!s) continue;
    if (s.series) for (const x of s.series) out.indicators.push({ indicator: name + (x.name || x.label ? ": " + (x.name || x.label) : ""), unit, ...latest(s.dates, Object.values(x).find(Array.isArray) || [], n) });
    else out.indicators.push({ indicator: name, unit, ...(s.trigger !== undefined ? { trigger: s.trigger } : {}), ...latest(s.dates, s.values, n) });
  }
  if (d.rec) out.nber_recessions = d.rec;
  return out;
}

async function weeklyBrief(a, ctx) {
  const w = (await repoJson(ctx, "interview_prep.json")).week || {};
  return { week_of: w.of, updated: w.updated, intro: w.intro, topics: w.topics, url: SITE + "/interview-prep/" };
}

const TOPICS = ["accounting", "valuation", "lbo", "mergers-and-acquisitions", "markets", "rates-and-the-fed", "stock-pitch", "brainteasers-and-mental-maths", "behavioural-and-fit", "private-equity", "probability-and-statistics"];
const CATS = ["macro", "equities", "rates", "fx", "commodities", "pitch"];

async function interviewQuestions(a, ctx) {
  const cat = oneOf(a.category, "category", CATS), topic = oneOf(a.topic, "topic", TOPICS), q = str(a.query);
  const limit = int(a.limit, 8, 1, 30), offset = int(a.offset, 0, 0, 5000);
  if (cat && topic) throw new ToolError("Give a category (markets questions) or a topic (technical questions), not both.");
  let all = [];
  if (!topic) {
    const d = await repoJson(ctx, "interview_prep.json");
    all = (d.questions || []).filter((x) => !cat || x.cat === cat).map((x) => ({ set: "markets: " + x.cat, question: x.q, answer: x.a, follow_up: x.follow || null }));
  }
  if (!cat) {
    for (const t of topic ? [topic] : q ? TOPICS : []) {
      let d;
      try { d = await repoJson(ctx, "technicals/" + t + ".json"); } catch (e) { if (topic) throw e; continue; }
      for (const x of d.questions || []) all.push({ set: "technical: " + t, level: x.level || null, question: x.q, answer: Array.isArray(x.a) ? x.a.join("\n\n") : x.a, follow_up: x.follow || null });
    }
  }
  if (q) all = all.filter((x) => has(x.question + " " + x.answer, q));
  return {
    total: all.length, offset, questions: all.slice(offset, offset + limit),
    note: "Model answers written by Andra Markets for practice. With no topic and no query, only the markets question bank is listed." + (all.length > offset + limit ? " More: call again with offset " + (offset + limit) + "." : ""),
    categories: CATS, topics: TOPICS,
  };
}

async function technicalTopic(a, ctx) {
  const topic = oneOf(a.topic, "topic", TOPICS);
  if (!topic) throw new ToolError("topic is required: one of " + TOPICS.join(", ") + ".");
  const d = await repoJson(ctx, "technicals/" + topic + ".json");
  return { topic: d.name, summary: d.lede || d.short, reviewed: d.reviewed || null, what_to_know: d.essentials, worked_example: d.example, common_mistakes: d.mistakes, practice_questions: (d.questions || []).length, note: "The practice questions are in search_interview_questions with this topic.", url: SITE + "/break-into-wall-street/technicals/" + topic + "/" };
}

const GUIDE = ["roles", "cv", "networking", "visas", "certifications", "resources"];

async function careersGuide(a, ctx) {
  const section = oneOf(a.section, "section", GUIDE), item = str(a.item).toLowerCase();
  const d = await repoJson(ctx, "path_to_wall_street.json"), url = SITE + "/break-into-wall-street/";
  if (!section) {
    return {
      guide: "Break into Wall Street", summary: d.lede, reviewed: d.reviewed, url,
      sections: { roles: (d.roles || []).map((r) => r.name), cv: "The rules of a one-page CV and " + (d.cv?.templates || []).length + " sample CVs", networking: "How to network and " + (d.networking?.templates || []).length + " email templates", visas: (d.visas?.regions || []).map((r) => r.name), certifications: (d.certifications || []).map((c) => c.name), resources: "Where to read more" },
      note: "Call again with a section.",
    };
  }
  if (section === "cv" || section === "networking") {
    const s = d[section] || {}, list = s.templates || [];
    if (item) {
      const t = list.find((x) => x.id === item) || list.find((x) => has(x.name + " " + (x.chip || ""), item));
      if (!t) throw new ToolError("No template called \"" + item + "\". The templates: " + list.map((x) => x.id).join(", ") + ".");
      return { section, template: t, url };
    }
    return { section, reviewed: d.reviewed, [section === "cv" ? "rules" : "steps"]: s.rules || s.steps, templates: list.map((x) => ({ id: x.id, name: x.name, ...(x.subject ? { subject: x.subject } : {}), ...(x.group ? { group: x.group } : {}) })), note: "Call again with item set to a template's id to read it in full.", url };
  }
  return { section, reviewed: d.reviewed, [section]: d[section], url };
}

const GROUPS = { bulge: "Banks", boutique: "Boutiques", am: "Asset managers", hf: "Hedge funds", quant: "Trading and quant" };

async function recruitingCalendar(a, ctx) {
  const group = oneOf(a.group, "group", Object.keys(GROUPS)), kind = oneOf(a.kind, "kind", ["summer", "insight", "fulltime"]);
  const status = oneOf(a.status, "status", ["confirmed", "expected", "rolling", "unknown"]), firm = str(a.firm), division = str(a.division), limit = int(a.limit, 20, 1, 150);
  const d = await repoJson(ctx, "recruiting_calendar.json");
  const all = (d.rows || []).filter((r) => (!group || r.group === group) && (!kind || r.kind === kind) && (!status || r.status === status) && (!firm || has(r.firm, firm)) && (!division || (r.divisions || []).some((x) => x.toLowerCase() === division.toLowerCase())));
  return {
    note: "US programmes only. Each date comes from the firm's own careers site; an expected window comes from the last cycle and says what it rests on. Check the firm's page before you rely on a date.",
    total: all.length,
    programmes: all.slice(0, limit).map((r) => ({ firm: r.firm, type: GROUPS[r.group] || r.group, programme: r.programme, kind: r.kind, cycle: r.cycle, divisions: r.divisions, locations: r.locations, eligibility: r.eligibility, status: r.status, opens: r.opens || r.opens_window || null, closes: r.closes || r.closes_window || null, confidence: r.confidence, basis: r.basis, checked: r.checked || r.verified || null, apply: r.url })),
    url: SITE + "/recruiting-calendar/",
  };
}

// Hedge Fund Data: one reader for each data set, each cut down to what answers a question.
const HF = {
  futures_positioning: {
    about: "CFTC Commitments of Traders: speculators' (non-commercial) positions in 27 futures, weekly. query filters by contract or group; history adds past weeks.",
    async run(a, ctx) {
      const d = await hfData(ctx, "positioning"), n = int(a.history, 1, 1, 52), q = str(a.query);
      return {
        as_of: d.asof, next_report: d.next, columns: ["date", "speculators_long", "speculators_short", "speculators_net", "net_as_pct_of_open_interest", "open_interest"],
        contracts: (d.cot || []).filter((c) => !q || has(c.n + " " + c.g, q)).map((c) => ({ contract: c.n, group: c.g, percentile_of_3y_range: c.p, weeks: tail(c.w, n) })),
        note: "percentile_of_3y_range: where this week's net position sits in its three-year range, 0 (most short) to 100 (most long).",
      };
    },
  },
  short_sale_volume: {
    about: "FINRA daily short sale volume: the share of each day's reported volume sold short, for the market and the most traded names, largest volume first. query is one ticker.",
    async run(a, ctx) {
      const d = await hfData(ctx, "positioning"), n = int(a.history, 5, 1, 30), q = str(a.query).toUpperCase(), limit = int(a.limit, 20, 1, 100);
      const dates = tail(d.dates || [], n), all = Object.entries(d.sh || {}).filter(([k]) => !q || k === q).sort((x, y) => (y[1].v || 0) - (x[1].v || 0));
      return {
        unit: "% of reported volume sold short", dates, market: tail(d.mkt || [], n), total: all.length,
        shares: all.slice(0, limit).map(([k, v]) => ({ ticker: k, short_share: tail(v.r, n), average_30_sessions: v.a, last_volume: v.v })),
        note: "Short sale volume is not short interest: much of it is market makers hedging.",
      };
    },
  },
  insider_trades: {
    about: "SEC Form 4 open-market purchases and sales by company insiders, with the insider's role (never the name). query filters by ticker or company; side by buy or sell.",
    async run(a, ctx) {
      const d = await hfData(ctx, "insiders"), q = str(a.query), limit = int(a.limit, 25, 1, 100), side = oneOf(a.side, "side", ["buy", "sell"]);
      const all = (d.trades || []).filter((t) => (!side || t.k === (side === "buy" ? "P" : "S")) && (!q || t.t === q.toUpperCase() || has(t.c, q)));
      all.sort((x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : y.v - x.v));
      return { fetched: d.fetched, total: all.length, trades: all.slice(0, limit).map((t) => ({ date: t.d, ticker: t.t, company: t.c, side: t.k === "P" ? "buy" : "sell", shares: t.sh, price: t.px, value_usd: t.v, roles: t.roles, insiders: (t.o || []).length || 1 })) };
    },
  },
  government_contracts: {
    about: "USAspending: US federal contract actions of $10 million or more, with the listed company behind each when there is one. query filters by recipient, company, ticker or agency.",
    async run(a, ctx) {
      const d = await hfData(ctx, "insiders"), q = str(a.query), limit = int(a.limit, 25, 1, 100);
      const all = (d.acts || []).filter((x) => !q || x.t === q.toUpperCase() || has([x.r, x.c, x.a, x.w].join(" "), q));
      all.sort((x, y) => (x.d < y.d ? 1 : x.d > y.d ? -1 : y.v - x.v));
      return { total: all.length, actions: all.slice(0, limit).map((x) => ({ date: x.d, amount_usd: x.v, recipient: x.r, ticker: x.t, listed_company: x.c, agency: x.a, what: x.w })) };
    },
  },
  prediction_markets: {
    about: "Polymarket and Kalshi: the most traded events and the probability each outcome is priced at. query filters by title or tag.",
    async run(a, ctx) {
      const d = await hfData(ctx, "predictions"), q = str(a.query), limit = int(a.limit, 10, 1, 40);
      const all = (d.ev || []).filter((e) => !q || has(e.t + " " + (e.g || []).join(" "), q)).sort((x, y) => (y.v24 || 0) - (x.v24 || 0));
      return {
        fetched: d.fetched, total: all.length, note: "probability is the last price, 0 to 1; before is the price a day earlier when the venue gives it. Prices on a prediction market are not forecasts by Andra Markets.",
        events: all.slice(0, limit).map((e) => ({ venue: e.v, title: e.t, url: e.u, ends: e.end, volume_24h_usd: e.v24, volume_usd: e.vol, outcomes: (e.o || []).slice(0, 8).map((o) => ({ outcome: o[0], probability: o[1], before: o[2] })) })),
      };
    },
  },
  wikipedia_attention: {
    about: "Daily Wikipedia page views for 287 companies and market subjects: what readers are looking up. query filters by name, ticker or group; with no query, the largest rises against the 28 days before.",
    async run(a, ctx) {
      const d = await hfData(ctx, "attention"), q = str(a.query), limit = int(a.limit, 15, 1, 60), n = int(a.history, 0, 0, 60);
      const avg = (v) => v.length ? v.reduce((s, x) => s + (x || 0), 0) / v.length : 0;
      const all = (d.arts || []).filter((x) => !q || x.k === q.toUpperCase() || has(x.n + " " + x.g, q)).map((x) => {
        const week = avg(x.v.slice(-7)), base = avg(x.v.slice(-35, -7));
        return { name: x.n, key: x.k, group: x.g, article: "https://en.wikipedia.org/wiki/" + x.a, views_last_day: last(x.v), daily_average_7d: Math.round(week), daily_average_28d_before: Math.round(base), change_pct: base ? Math.round((week / base - 1) * 1000) / 10 : null, ...(n ? { daily_views: tail(x.v, n) } : {}) };
      }).sort((x, y) => (y.change_pct ?? -1e9) - (x.change_pct ?? -1e9));
      return { last_day: d.last, total: all.length, articles: all.slice(0, limit) };
    },
  },
  power_demand: {
    about: "EIA: daily electricity demand for ten US grids. query filters by grid name or code; history adds past days.",
    async run(a, ctx) {
      const d = await hfData(ctx, "power"), q = str(a.query), n = int(a.history, 7, 1, 90);
      return {
        fetched: d.pfetched, unit: "MWh a day",
        grids: (d.grids || []).filter((g) => !q || has(g.code + " " + g.name, q)).map((g) => {
          const v = g.mwh || [], end = new Date(Date.parse(g.first + "T00:00:00Z") + (v.length - 1) * 864e5).toISOString().slice(0, 10);
          return { grid: g.name, code: g.code, last_day: end, last_days: tail(v, n), same_day_a_year_before: v.length > 365 ? v[v.length - 365] : null };
        }),
        lower_48_last_hour: d.hourly && d.hourly.length ? { hour_utc: last(d.hourly)[0], mw: last(d.hourly)[1] } : null,
      };
    },
  },
  air_passengers: {
    about: "TSA checkpoint numbers: travellers screened at US airports each day. history sets how many days (default 14).",
    async run(a, ctx) {
      const d = await hfData(ctx, "power"), n = int(a.history, 14, 1, 120), days = Object.keys(d.pax || {}).sort();
      return {
        unit: "travellers screened a day", days: tail(days, n).map((k) => {
          const y = new Date(Date.parse(k + "T00:00:00Z") - 364 * 864e5).toISOString().slice(0, 10); // the same weekday a year before
          return { date: k, travellers: d.pax[k], same_weekday_a_year_before: d.pax[y] ?? null };
        }),
      };
    },
  },
  business_jets: {
    about: "OpenSky: aircraft in the air, the business jets among them and the airfields they gather at, by day (no owner or operator is kept).",
    async run(a, ctx) {
      const d = await hfData(ctx, "jets"), n = int(a.history, 7, 1, 14), names = Object.fromEntries((d.hubs || []).map((h) => [h.code, h.name]));
      const hubs = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [names[k] ? names[k] + " (" + k + ")" : k, v]));
      return {
        sampled: new Date((d.time || 0) * 1000).toISOString(), aircraft_heard: d.aircraft, airborne: d.airborne, by_region: d.by_region, business_jets_heard: (d.jets || []).length, business_jets_at_hubs_now: hubs(d.hubnow),
        daily: Object.entries(d.daily || {}).sort().slice(-n).map(([k, v]) => ({ date: k, samples: v.samples, average_airborne: v.airborne, business_jets: v.bizjets, business_jets_airborne: v.bizjets_airborne, average_business_jets_at_hubs: hubs(v.hubs) })),
      };
    },
  },
  shipping_chokepoints: {
    about: "IMF PortWatch: daily vessel transits through 28 chokepoints (Suez, Hormuz, Panama, Malacca...), by vessel type. query filters by chokepoint; history sets how many days (default 7).",
    async run(a, ctx) {
      const d = await hfData(ctx, "ships", ',"AIS":'), q = str(a.query), n = int(a.history, 7, 1, 60), pw = d.PW || {};
      const avg = (v) => { const x = v.filter((y) => y !== null); return x.length ? Math.round(x.reduce((s, y) => s + y, 0) / x.length * 10) / 10 : null; };
      return {
        last_day: (pw.dates || [])[1], unit: "transits a day",
        chokepoints: (pw.cp || []).filter((c) => !q || has(c.name, q)).map((c) => ({ chokepoint: c.name, average_7d: avg(c.t.slice(-7)), average_7d_a_year_before: c.t.length >= 371 ? avg(c.t.slice(-371, -364)) : null, tankers_7d: avg((c.tk || []).slice(-7)), containers_7d: avg((c.ct || []).slice(-7)), dry_bulk_7d: avg((c.db || []).slice(-7)), ...(q || a.history ? { total_last_days: tail(c.t, n) } : {}) })),
      };
    },
  },
  fires_from_orbit: {
    about: "NASA FIRMS: heat anomalies seen from orbit over 16 regions that matter to markets (gas flaring at oil fields, refineries, industry).",
    async run(a, ctx) {
      const d = await hfData(ctx, "orbit"), t = d.t || {}, q = str(a.query);
      return { fetched: t.fetched, detections_worldwide: t.total, note: "count: detections in the last day; frp: their fire radiative power in MW.", regions: (t.regions || []).filter((r) => !q || has(r.name + " " + r.why, q)).map((r) => ({ region: r.name, why: r.why, ...(t.latest || {})[r.key] })) };
    },
  },
  night_lights: {
    about: "NASA Black Marble: monthly radiance of night lights over 13 places (factory regions, cities, ports). query filters by place; history sets how many months (default 13).",
    async run(a, ctx) {
      const d = await hfData(ctx, "orbit"), nl = d.n || {}, q = str(a.query), n = int(a.history, 13, 1, 40), months = Object.keys(nl.data || {}).sort().slice(-n);
      return { unit: "mean radiance, nW/cm²/sr", months, places: (nl.regions || []).filter((r) => !q || has(r.name + " " + r.why, q)).map((r) => ({ place: r.name, why: r.why, mean_radiance: months.map((m) => (nl.data[m][r.key] || {}).mean ?? null) })) };
    },
  },
};

async function hedgeFundData(a, ctx) {
  const names = Object.keys(HF), set = oneOf(a.dataset, "dataset", names);
  if (!set) return { datasets: Object.fromEntries(names.map((k) => [k, HF[k].about])), note: "Call again with a dataset.", url: SITE + "/hedge-fund-data/" };
  return { dataset: set, ...(await HF[set].run(a, ctx)), url: SITE + "/hedge-fund-data/" };
}

// ---------- what the pages show from Yahoo Finance ----------

const r4 = (v) => typeof v === "number" ? Math.round(v * 1e4) / 1e4 : v;
const lastAt = (values) => { let i = values.length - 1; while (i >= 0 && values[i] === null) i--; return i; };
const DASHBOARDS = ["sector-heatmap", "volatility-term-structure", "global-indices", "fx-majors", "commodities", "credit-spreads", "inflation-and-labour", "watchlist-breadth", "cross-asset-correlation"];

async function getDashboard(a, ctx) {
  const slug = oneOf(a.dashboard, "dashboard", DASHBOARDS), n = int(a.history, 0, 0, 120);
  if (!slug) throw new ToolError("dashboard is required: one of " + DASHBOARDS.join(", ") + ".");
  const d = await pageJson(ctx, "dashboards/" + slug + "/", "dd-data"), out = { dashboard: slug, url: SITE + "/dashboards/" + slug + "/" };
  const series = (dates, list) => (list || []).map((x) => { const i = lastAt(x.values); return i < 0 ? { name: x.name } : { name: x.name, date: dates[i], value: r4(x.values[i]), ...(n ? { history: dates.slice(Math.max(0, i - n + 1), i + 1).map((dt, j) => [dt, r4(x.values[Math.max(0, i - n + 1) + j])]) } : {}) }; });
  if (d.kind === "perf") {
    out.unit = d.sign ? "the dollar's % change against each currency over each range: above zero is a stronger dollar" : "% change over each range"; out.names = d.names;
    out.ranges = Object.fromEntries(Object.entries(d.ranges || {}).map(([k, v]) => [k, { from: v.from && v.from[0], to: v.to && v.to[0], values: v.values.map(r4) }]));
    if (n && d.hist) out.levels = series(d.hist.dates, d.hist.series);
  } else if (d.kind === "curve") {
    Object.assign(out, { labels: d.labels, date: d.date, values: d.values.map(r4), before: Object.fromEntries(Object.entries(d.compare || {}).map(([k, v]) => [k, { date: v.date, values: v.values.map(r4) }])) });
    if (n && d.hist) out.history = series(d.hist.dates, d.hist.series);
  } else if (d.kind === "lines") {
    if (d.unit) out.unit = d.unit;
    out.series = series(d.dates, d.series);
  } else if (d.kind === "breadth") {
    out.columns = ["date", "advancers", "decliners", "unchanged"]; out.sessions = tail(d.sessions || [], n || 10);
  } else if (d.kind === "matrix") {
    out.note = "Correlation of daily returns over each window."; out.names = d.names; out.windows = d.windows;
  } else if (d.kind === "macro") {
    out.series = series(d.dates, [...(d.measures || []), { name: "Unemployment rate", values: d.unrate || [] }, { name: "Payrolls, monthly change, thousands", values: d.jobs || [] }]);
  } else throw new ToolError("This dashboard is being rebuilt. Try again in a few minutes.");
  out.source = "As shown on the dashboard page, which names its source (mostly Yahoo Finance, end of day, and FRED).";
  return out;
}

async function getCompany(a, ctx) {
  const q = str(a.company), n = int(a.history, 0, 0, 250);
  if (!q) throw new ToolError("company is required: a ticker or a name.");
  const cos = (await searchIndex(ctx)).filter((e) => e.g === "Companies");
  const hit = cos.find((e) => (e.m || "").toUpperCase() === q.toUpperCase()) || cos.find((e) => e.t.toLowerCase() === q.toLowerCase()) || cos.find((e) => has(e.t + " " + (e.k || ""), q));
  if (!hit) throw new ToolError("No company page for \"" + q + "\". The site covers the S&P 1500, the STOXX Europe 600 and the 900 largest in six Asian markets; try the ticker.");
  if (!/^companies\/[a-z0-9.-]+\/$/.test(hit.u)) throw new ToolError("Not found.");
  const d = await pageJson(ctx, hit.u, "co-data"), hist = d.hist || [], me = (d.peers || []).find((p) => p.t === d.t);
  const ratios = (p) => ({ ticker: p.t, name: p.n, pe: p.pe, revenue_growth_pct: p.g, operating_margin_pct: p.om, debt_to_equity_pct: p.de, dividend_yield_pct: p.dy });
  const chg = (k) => hist.length > k ? Math.round((last(hist)[1] / hist[hist.length - 1 - k][1] - 1) * 1e4) / 100 : null;
  const out = {
    ticker: d.t, name: d.name, about: hit.k || null, url: SITE + "/" + hit.u, price: d.price, price_date: d.date, currency: d.cur, statements_currency: d.fcur, benchmark: d.bn,
    price_change_pct: { "1_session": chg(1), "1_month": chg(21), "3_months": chg(63), "1_year": hist.length > 1 ? Math.round((last(hist)[1] / hist[0][1] - 1) * 1e4) / 100 : null },
    ratios: me ? ratios(me) : null, pe_latest: d.pe && d.pe.length ? { date: last(d.pe)[0], pe: last(d.pe)[1] } : null,
    fiscal_year: d.fy, income_breakdown_bn: d.comp ? { revenue: d.comp.rev, costs: d.comp.parts, net_income: d.comp.ni } : null,
    annual_bn: d.years || null, quarterly: d.quarters ? { quarters: d.quarters.labels, revenue_bn: d.quarters.rev, eps: d.quarters.eps } : null, dcf_inputs: d.dcf || null,
    sector_peers: (d.peers || []).filter((p) => p.t !== d.t).slice(0, 8).map(ratios),
    note: "Yahoo Finance, as on the company page: the price is the close on price_date, not a live quote. annual_bn is in billions of the statements' currency (eps per share). ratios: P/E on the last four quarters' diluted EPS; growth and margin for the last fiscal year.",
  };
  if (n) out.closes = tail(hist, n);
  return out;
}

async function getWorldMarkets(a, ctx) {
  const q = str(a.country), d = await pageJson(ctx, "world/", "wm-data"), axes = d.axes || [];
  const list = (d.markets || []).filter((m) => !q || m.iso === q.toUpperCase() || has(m.name + " " + m.index, q));
  if (q && !list.length) throw new ToolError("No market called \"" + q + "\". The page covers " + (d.markets || []).length + " markets: use the country's name.");
  const detail = q && list.length <= 3;
  return {
    measures: Object.fromEntries(axes.map((x) => [x.k, x.label + ", " + x.unit])), total: list.length,
    markets: list.map((m) => ({ country: m.name, index: m.index, ...Object.fromEntries(axes.filter((x) => (d.figures[m.iso] || {})[x.k]).map((x) => { const f = d.figures[m.iso][x.k]; return [x.k, detail ? { value: f.v, when: f.when, source: f.src } : f.v]; })) })),
    note: detail ? undefined : "Ask for one country to see each figure's date and source (Yahoo Finance for the index, the OECD and the World Bank for the economy).", url: SITE + "/world/",
  };
}

async function getFx(a, ctx) {
  const q = str(a.pair).toLowerCase().replace(/[^a-z0-9 ]/g, ""), n = int(a.history, 0, 0, 250), d = await pageJson(ctx, "fx/", "fx-data"), dates = (d.hist || {}).dates || [];
  const list = (d.pairs || []).filter((p) => !q || p.key === q.replace(/ /g, "") || has(p.name + " " + (p.ccy || "") + " " + p.group, q));
  if (q && !list.length) throw new ToolError("No pair called \"" + q + "\". Try a pair as EURUSD or a currency code.");
  return {
    total: list.length, pairs: list.map((p) => {
      const v = ((d.hist || {}).series || {})[p.key] || [], i = lastAt(v), m = (d.moves || {})[p.key] || {};
      return { pair: p.name, quote: p.quote, group: p.group, ...(i >= 0 ? { rate: v[i], date: dates[i] } : {}), change_pct: { day: m.d1, week: m.w1, month: m.m1, year_to_date: m.ytd }, ...(n && i >= 0 ? { history: dates.slice(Math.max(0, i - n + 1), i + 1).map((dt, j) => [dt, v[Math.max(0, i - n + 1) + j]]) } : {}) };
    }),
    note: "End-of-day rates as on the FX page (Yahoo Finance and central bank reference rates), not live quotes. change_pct is the move in the pair as quoted.", url: SITE + "/fx/",
  };
}

// ---------- crypto ----------

const CRYPTO = ["market", "derivatives", "stablecoins", "network"];
const dayPlus = (start, n) => new Date(Date.parse(start + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const unixDay = (t) => new Date(t * 1000).toISOString().slice(0, 10);

async function getCrypto(a, ctx) {
  const coin = str(a.coin), section = oneOf(a.section, "section", CRYPTO) || "market", n = int(a.history, 0, 0, 365), limit = int(a.limit, 30, 1, 60);
  if (coin) {
    const idx = await searchIndex(ctx), q = coin.toLowerCase();
    const coins = idx.filter((e) => /^crypto\/[a-z0-9-]+\/$/.test(e.u) && (/^Crypto, /.test(e.m || "") || e.u === "crypto/bitcoin/"));
    const sym = (e) => e.u === "crypto/bitcoin/" ? "btc" : (e.m || "").slice(8).toLowerCase();
    const hit = coins.find((e) => sym(e) === q) || coins.find((e) => e.t.toLowerCase() === q || e.u === "crypto/" + q + "/") || coins.find((e) => has(e.t, q));
    if (!hit) throw new ToolError("No page for a coin called \"" + coin + "\". The site covers the hundred largest: try its symbol.");
    const d = await pageJson(ctx, hit.u, "btc-data"), p = (d.p || []).slice();
    // The daily series ends yesterday on some pages and today on others: the page's last price is today's point
    if (d.now && dayPlus(d.start, p.length - 1) < d.now[0]) p.push(d.now[1]);
    const price = d.now ? d.now[1] : last(p), top = Math.max(...p, price);
    const back = (k) => p.length > k && p[p.length - 1 - k] ? Math.round((price / p[p.length - 1 - k] - 1) * 1e4) / 100 : null;
    const out = { coin: d.name || hit.t, symbol: sym(hit).toUpperCase(), url: SITE + "/" + hit.u, price_usd: price, date: d.now ? d.now[0] : dayPlus(d.start, p.length - 1), change_pct: { day: back(1), week: back(7), month: back(30), year: back(365) }, record_high_usd: top, below_record_pct: Math.round((price / top - 1) * 1e4) / 100, history_starts: d.start, halvings: d.halvings && d.halvings.length ? d.halvings : undefined, note: "Daily prices from Coin Metrics or CoinGecko, as on the coin's page; the price is the page's last, not a live quote." };
    if (n) out.daily_closes = tail(p, n).map((v, i, arr) => [dayPlus(d.start, p.length - arr.length + i), v]);
    return out;
  }
  if (section === "market") {
    const html = await siteText(ctx, "crypto/prices/"), seen = new Set(), moves = [];
    for (const m of html.matchAll(/<tr><th scope="row"><a href="[^"]*crypto\/([a-z0-9-]+)\/">([\s\S]*?)<\/a>\s*<span class="cs-sym">([\s\S]*?)<\/span><\/th>([\s\S]*?)<\/tr>/g)) {
      if (seen.has(m[1])) continue;
      seen.add(m[1]);
      const c = (m[4].match(/<td[^>]*>[\s\S]*?<\/td>/g) || []).map(text);
      moves.push({ coin: text(m[2]), symbol: text(m[3]), day: c[0], week: c[1], month: c[2], year: c[3] });
    }
    const size = /The whole crypto market, ([^,<]+),/.exec(html), meta = /<p class="note__meta">([\s\S]*?)<\/p>/.exec(html);
    return {
      updated: meta ? text(meta[1].replace(/<\/span>/g, "</span> · ")).replace(/\s*·\s*$/, "") : null, market_value: size ? size[1] : null,
      shares: [...html.matchAll(/<div class="mk-row"><span>([\s\S]*?)<\/span>[\s\S]*?<span>([\s\S]*?)<\/span><\/div>/g)].map((m) => ({ part: text(m[1]), share: text(m[2]) })),
      moves: moves.slice(0, limit), note: "The largest coins' change in price over a day, a week, a month and a year (CoinGecko). Ask with coin for one coin's price and history; the other sections are " + CRYPTO.slice(1).join(", ") + ".", url: SITE + "/crypto/prices/",
    };
  }
  if (section === "derivatives") {
    const d = await pageJson(ctx, "crypto/derivatives/", "dv-data"), at = (arr) => { const i = lastAt(arr || []); return i < 0 ? null : { date: dayPlus(d.start, d.d[i]), value: arr[i] }; }, f = d.fund;
    return {
      source: "Deribit, Bitcoin", bitcoin_usd: d.und, implied_volatility_dvol: { unit: "% a year, the next 30 days as options price them", ...at(d.dvol) }, realised_volatility_30d: { unit: "% a year", ...at(d.real) },
      perpetual_funding: f ? { unit: "% a year; above zero, longs pay shorts", date: dayPlus(f.start, last(f.d)), value: last(f.v), ...(n ? { history: tail(f.v, n).map((v, i, arr) => [dayPlus(f.start, f.d[f.d.length - arr.length + i]), v]) } : {}) } : null,
      futures_curve: { columns: ["days_to_expiry", "premium_over_bitcoin_pct", "expiry"], rows: d.curve }, volatility_smile: { columns: ["strike_usd", "implied_volatility_pct"], rows: (d.smile || []).filter((_, i, arr) => i % Math.ceil(arr.length / 14) === 0) }, url: SITE + "/crypto/derivatives/",
    };
  }
  if (section === "stablecoins") {
    const d = await pageJson(ctx, "crypto/stablecoins/", "sd-data"), one = (x) => x && x.v.length ? { date: unixDay(last(x.t)), value: last(x.v), a_year_before: x.v.length > 365 ? x.v[x.v.length - 366] : null, ...(n ? { history: tail(x.v, n).map((v, i, arr) => [unixDay(x.t[x.t.length - arr.length + i]), v]) } : {}) } : null;
    return { unit: "$ billion", stablecoins_in_circulation: one(d.total), value_locked_in_defi: one(d.tvl), url: SITE + "/crypto/stablecoins/" };
  }
  const d = await pageJson(ctx, "crypto/network/", "nw-data"), h = d.hash || {}, fe = d.fees || {};
  return {
    bitcoin_hash_rate: h.v && h.v.length ? { unit: "EH/s", date: dayPlus(h.start, (h.v.length - 1) * (h.step || 1)), value: last(h.v) } : null,
    fees: fe.t && fe.t.length ? { unit: "sat/vB", at: new Date(last(fe.t) * 1000).toISOString(), median: last(fe.mid), top_of_block: last(fe.top) } : null, halvings: h.halvings, url: SITE + "/crypto/network/",
  };
}

// ---------- the tool list ----------

const S = (description, extra = {}) => ({ type: "string", description, ...extra });
const I = (description, min, max, dflt) => ({ type: "integer", description: description + " Default " + dflt + ".", minimum: min, maximum: max });
const D = (what) => S(what + ", as YYYY-MM-DD.", { pattern: "^\\d{4}-\\d{2}-\\d{2}$" });
const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });

export const TOOLS = [
  { name: "search_site", title: "Search Andra Markets", run: searchSite,
    description: "Search everything on andramarkets.com by words: close notes, research reports, pages and tools, dashboards and the 3,000 company pages. Returns titles and links, not the content. Use it to find a page to send the reader to, or a report, note or company to read with the other tools.",
    inputSchema: obj({ query: S("Words to look for, for example \"yield curve\" or \"Nvidia\"."), section: S("Only this part of the site.", { enum: SECTIONS }), limit: I("How many results.", 1, 50, 10) }, ["query"]) },
  { name: "list_close_notes", title: "List the daily close notes", run: listCloseNotes,
    description: "The daily US market close notes Andra Markets has published, newest first, with each note's date and headline. One note per US trading day.",
    inputSchema: obj({ from: D("First day"), to: D("Last day"), limit: I("How many notes.", 1, 100, 10) }) },
  { name: "get_close_note", title: "Read a daily close note", run: getCloseNote,
    description: "The full text of one daily US market close note: headline, takeaways, the desk view, what to watch next, a paragraph for each asset class (equities, rates, credit, FX, commodities, volatility, digital assets, international), the session's closes, and the S&P 500's leaders and laggards. With no date, the latest note.",
    inputSchema: obj({ date: D("The session's date; leave out for the latest note") }) },
  { name: "list_research", title: "List research reports", run: listResearch,
    description: "The Research Library: Andra Markets' research reports and weekly market reviews, newest first, each with its slug, summary, topics and a link to its PDF. To read a report itself, pass its slug to get_research_report.",
    inputSchema: obj({ query: S("Words in the title or summary."), type: S("research: a report on a company, deal or theme. weekly: a weekly market review.", { enum: ["research", "weekly"] }), tag: S("Only this asset class.", { enum: ["equities", "macro", "rates", "fx", "credit", "commodities"] }), from: D("Published on or after"), to: D("Published on or before"), limit: I("How many reports.", 1, 100, 15) }) },
  { name: "get_research_report", title: "Read a research report", run: getResearchReport,
    description: "The full text of one report or weekly review of the Research Library, read from its PDF, by the slug list_research returns. A long report comes in parts: pass the offset the answer names to read on. Charts and tables' layout are not in the text; the PDF link is.",
    inputSchema: obj({ slug: S("The report's slug, as list_research returns it, for example \"2026-103-berkshire-q3\"."), offset: I("Where to start, in characters.", 0, 5000000, 0) }, ["slug"]) },
  { name: "list_filings", title: "List the filings the Filing Analyzer has read", run: listFilings,
    description: "The SEC filings Andra Markets' Filing Analyzer has read, newest first: " + FORMS_NOTE + ". Each with its company or fund, form, period, filing date and how many findings it holds.",
    inputSchema: obj({ query: S("A ticker or words in the company's or fund's name, for example \"AAPL\" or \"Berkshire\"."), kind: S("company: a company's own reports. fund: a fund's holdings (13F).", { enum: ["company", "fund"] }), form: S("Only this form, for example 10-K, 10-Q or 13F-HR."), from: D("Filed on or after"), to: D("Filed on or before"), limit: I("How many filings.", 1, 100, 20) }) },
  { name: "get_filing", title: "Read a filing's analysis and pages", run: getFiling,
    description: "One SEC filing as the Filing Analyzer read it: a brief in plain words, every finding (a figure or fact, what it is, whether it reads well, badly or as a risk, the phrase it comes from, its section and page) and a link to the filing at the SEC. With pages, the filing's own text for those pages instead. With no accession, the entity's latest filing.",
    inputSchema: obj({ ticker: S("The ticker, as list_filings returns it (funds have an id in its place)."), accession: S("The filing's accession number, when the entity has several."), pages: S("One page or a range by position to read from the filing itself, for example \"12\" or \"12-15\". Leave out for the brief and findings.") }, ["ticker"]) },
  { name: "get_calendar", title: "Economic calendar", run: getCalendar,
    description: "The market calendar for about five weeks around today: economic releases for the US, euro area, UK, Japan and China with the previous and actual figures, central bank decisions and speeches, Treasury auctions, market holidays and options expiry, and company earnings with the EPS estimate, the result and the share's move on its first session. Times are New York time. There are no consensus forecasts for economic releases.",
    inputSchema: obj({ from: D("First day"), to: D("Last day"), region: S("Only this region.", { enum: REGIONS }), kind: S("macro: releases, central banks, auctions. market: holidays, expiry, index changes. earnings: company reports (left out unless asked for by kind or by name in query).", { enum: KINDS }), importance: S("Only events of this importance.", { enum: ["High", "Medium"] }), query: S("Words in the event's title, for example \"CPI\" or a company's name."), limit: I("How many events.", 1, 200, 40) }) },
  { name: "get_fed_rates", title: "Fed and Treasury rates", run: getFedRates,
    description: "US rates today: the Treasury yield curve from 1 month to 30 years against a week, a month and a year ago; the fed funds path futures imply after each coming FOMC meeting; the 2s10s and 3m10y spreads; fed funds against inflation and unemployment; the 10-year real yield and breakevens.",
    inputSchema: obj({ history: I("Past observations to add to each series (spreads, macro, real yields).", 0, 260, 0) }) },
  { name: "get_central_banks", title: "Central bank policy rates", run: getCentralBanks,
    description: "The policy rates of the Fed, the ECB, the Bank of England and the Bank of Japan: the rate today, since when, and their recent changes.",
    inputSchema: obj({ history: I("Past rate changes to list for each bank.", 0, 30, 3) }) },
  { name: "get_recession_watch", title: "US recession indicators", run: getRecessionWatch,
    description: "Five US recession indicators at their latest reading: the 10-year minus 3-month Treasury spread, the Sahm rule, jobless claims, the Baa credit spread and the Chicago Fed's financial conditions index, with the NBER's recession dates since 1970.",
    inputSchema: obj({ history: I("Past observations to add to each indicator.", 0, 260, 0) }) },
  { name: "get_company", title: "Company figures", run: getCompany,
    description: "One company's page: the last close, its move over a session, a month, three months and a year, valuation and quality ratios against sector peers, four fiscal years of revenue, net income, cash flow, debt, dividends, buybacks and EPS, the last five quarters, and the inputs of a DCF. Covers about 3,000 companies: the S&P 1500, the STOXX Europe 600 and the largest in Japan, Taiwan, South Korea, Hong Kong, China and India. End of day, not a live quote.",
    inputSchema: obj({ company: S("A ticker (AAPL) or a name (Apple)."), history: I("Past daily closes to add.", 0, 250, 0) }, ["company"]) },
  { name: "get_dashboard", title: "Market dashboards", run: getDashboard,
    description: "One of the nine market dashboards: sector-heatmap (S&P 500 sectors' performance), volatility-term-structure (the VIX curve), global-indices, fx-majors, commodities, credit-spreads, inflation-and-labour, watchlist-breadth (advancers and decliners) and cross-asset-correlation. End-of-day figures with their dates.",
    inputSchema: obj({ dashboard: S("The dashboard.", { enum: DASHBOARDS }), history: I("Past observations to add to each series.", 0, 120, 0) }, ["dashboard"]) },
  { name: "get_world_markets", title: "World markets by country", run: getWorldMarkets,
    description: "Fifty countries' markets side by side: the main index's return over a month and the year to date, its volatility, the currency against the dollar, the 10-year yield, GDP growth, inflation and unemployment. With no country, all fifty.",
    inputSchema: obj({ country: S("A country's name or its three-letter ISO code, for example \"Japan\" or JPN.") }) },
  { name: "get_fx", title: "FX rates", run: getFx,
    description: "Forty currency pairs and the dollar index: the last end-of-day rate and the move over a day, a week, a month and the year to date. With no pair, all of them.",
    inputSchema: obj({ pair: S("A pair as EURUSD, or a currency code or group (major, for example)."), history: I("Past daily rates to add.", 0, 250, 0) }) },
  { name: "get_crypto", title: "Crypto markets", run: getCrypto,
    description: "Crypto as on the site. With coin: one of the hundred largest coins' price, its change over a day, week, month and year, its record high and its daily history. Without: a section. market (the default): the whole market's value, Bitcoin's and stablecoins' share, and the largest coins' moves. derivatives: Bitcoin's implied and realised volatility, the perpetual's funding rate, the futures curve and the smile (Deribit). stablecoins: stablecoins in circulation and the value locked in DeFi. network: Bitcoin's hash rate and fees.",
    inputSchema: obj({ coin: S("A coin's symbol or name, for example BTC or Solana."), section: S("What to read when no coin is given.", { enum: CRYPTO }), history: I("Past daily observations to add.", 0, 365, 0), limit: I("How many coins in the market's moves.", 1, 60, 30) }) },
  { name: "get_weekly_markets_brief", title: "This week in markets, for interviews", run: weeklyBrief,
    description: "Interview Prep's weekly block: the things that moved markets this week, each with what happened, why it matters and how to talk about it in a markets interview.",
    inputSchema: obj({}) },
  { name: "search_interview_questions", title: "Finance interview questions", run: interviewQuestions,
    description: "Interview questions with model answers. Two sets: markets questions by category (macro, equities, rates, fx, commodities, pitch) and technical questions by topic (accounting, valuation, LBO, M&A...). Give a category or a topic, and words to search within them.",
    inputSchema: obj({ query: S("Words in the question or the answer, for example \"WACC\" or \"duration\"."), category: S("A category of markets questions.", { enum: CATS }), topic: S("A technical topic.", { enum: TOPICS }), limit: I("How many questions.", 1, 30, 8), offset: I("Skip this many, to read on.", 0, 5000, 0) }) },
  { name: "get_technical_topic", title: "Technical interview topic", run: technicalTopic,
    description: "One technical preparation page of Break into Wall Street: what to know, a worked example and the common mistakes, for accounting, valuation, LBO, M&A, markets, rates and the Fed, a stock pitch, brainteasers, behavioural and fit, private equity, or probability and statistics.",
    inputSchema: obj({ topic: S("The topic.", { enum: TOPICS }) }, ["topic"]) },
  { name: "get_careers_guide", title: "Break into Wall Street guide", run: careersGuide,
    description: "Break into Wall Street, a guide for students entering investment banking, sales and trading, asset management, equity research and hedge funds: the roles, the one-page CV with sample CVs, networking with email templates, visas, certifications and resources. With no section, the contents.",
    inputSchema: obj({ section: S("The section to read.", { enum: GUIDE }), item: S("For cv and networking: a template's id, to read that sample CV or email in full.") }) },
  { name: "get_recruiting_calendar", title: "Recruiting calendar and firms", run: recruitingCalendar,
    description: "US internship and graduate programmes at about 70 banks, boutiques, asset managers, hedge funds and trading firms: each programme's divisions, offices, eligibility, when applications open and close, how sure the date is, and the link to apply.",
    inputSchema: obj({ firm: S("Words in the firm's name, for example \"Goldman\"."), group: S("bulge: banks. boutique: boutiques. am: asset managers. hf: hedge funds. quant: trading and quant firms.", { enum: Object.keys(GROUPS) }), kind: S("The kind of programme.", { enum: ["summer", "insight", "fulltime"] }), division: S("A division as the calendar writes it, for example IB, S&T, AM, ER, Quant."), status: S("How firm the dates are.", { enum: ["confirmed", "expected", "rolling", "unknown"] }), limit: I("How many programmes.", 1, 150, 20) }) },
  { name: "get_hedge_fund_data", title: "Hedge Fund Data (alternative data)", run: hedgeFundData,
    description: "Alternative data from public sources, as on the Hedge Fund Data pages. Data sets: " + Object.entries(HF).map(([k, v]) => k + " (" + v.about.split(":")[0] + ")").join(", ") + ". With no dataset, what each holds.",
    inputSchema: obj({ dataset: S("The data set.", { enum: Object.keys(HF) }), query: S("Filters the rows: a ticker, a name, a contract, a place, depending on the data set."), side: S("insider_trades only.", { enum: ["buy", "sell"] }), history: I("How many past days, weeks or months to include, where the data set has a history.", 0, 260, "set by each data set"), limit: I("How many rows, where the data set is a list.", 1, 100, "set by each data set") }) },
];

const BY_NAME = Object.fromEntries(TOOLS.map((t) => [t.name, t]));
const LISTED = TOOLS.map(({ name, title, description, inputSchema }) => ({ name, title, description, inputSchema, annotations: { title, readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } }));

const INSTRUCTIONS = "Andra Markets (andramarkets.com) is a markets research platform. This server reads what it publishes: the daily US close note, the research library with each report's full text, the SEC filings its Filing Analyzer has read (brief, findings and the filing's pages), the economic calendar, Fed and central bank rates, recession indicators, alternative data (positioning, insiders, prediction markets, shipping and more), and a careers guide with interview questions and a recruiting calendar. It also reads the site's company pages (about 3,000 companies), market dashboards, world markets, FX rates and crypto. Everything is read-only and dated: say the date of what you quote and link the page the tool returns. Prices are end of day, never live quotes. Nothing here is investment advice.";

/** Runs one tool and returns its MCP result. */
export async function callTool(name, args, ctx) {
  const tool = BY_NAME[name];
  if (!tool) return null;
  try {
    if (args !== undefined && (args === null || typeof args !== "object" || Array.isArray(args))) throw new ToolError("arguments must be an object.");
    let out = JSON.stringify(await tool.run(args || {}, ctx));
    if (out.length > MAX_TEXT) throw new ToolError("That answer is too long to send (" + Math.round(out.length / 1000) + "k characters). Narrow it: a smaller limit or history, a query, or a date range.");
    return { content: [{ type: "text", text: out }] };
  } catch (e) {
    const known = e instanceof ToolError;
    if (!known) console.error("tool " + name + ":", e && e.stack || e);
    return { content: [{ type: "text", text: known ? e.message : "This could not be read just now. Try again in a minute." }], isError: true };
  }
}

// ---------- JSON-RPC over HTTP ----------

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, accept, x-client-info, mcp-protocol-version, mcp-session-id, last-event-id",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const reply = (body, status = 200, extra = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...CORS, ...(body === null ? {} : { "Content-Type": "application/json" }), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra } });
const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function rpc(msg, ctx) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg) || msg.jsonrpc !== "2.0") return rpcError(null, -32600, "Invalid request");
  const { id, method, params } = msg;
  if (typeof method !== "string") return null;      // a response sent to us: nothing to do
  if (id === undefined || id === null) return null;                    // a notification: no answer
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  switch (method) {
    case "initialize": {
      const asked = params && params.protocolVersion;
      return ok({ protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0], capabilities: { tools: { listChanged: false } }, serverInfo: { name: "andra-markets", title: "Andra Markets", version: VERSION, websiteUrl: SITE }, instructions: INSTRUCTIONS });
    }
    case "ping": return ok({});
    case "tools/list": return ok({ tools: LISTED });
    case "tools/call": {
      if (!params || typeof params.name !== "string") return rpcError(id, -32602, "Invalid params: name is required");
      const result = await callTool(params.name, params.arguments, ctx);
      return result ? ok(result) : rpcError(id, -32602, "Unknown tool: " + params.name.slice(0, 80));
    }
    case "resources/list": return ok({ resources: [] });
    case "resources/templates/list": return ok({ resourceTemplates: [] });
    case "prompts/list": return ok({ prompts: [] });
    default: return rpcError(id, -32601, "Method not found");
  }
}

/** The whole server: a Request in, a Response out. `ctx.fetch` is replaced in the tests. */
export async function handle(request, ctx = { fetch: (u, o) => fetch(u, o) }) {
  if (request.method === "OPTIONS") return reply(null, 204);
  if (request.method === "GET" || request.method === "HEAD") {
    // An assistant asking for a stream gets 405, as the protocol says when there is none; a person
    // opening the address in a browser gets a line saying what this is.
    if ((request.headers.get("Accept") || "").includes("text/event-stream")) return reply(rpcError(null, -32000, "This server has no event stream: send POST."), 405, { Allow: "POST, OPTIONS" });
    return reply({ name: "Andra Markets MCP server", version: VERSION, about: "A Model Context Protocol server. Add this address to an assistant as a custom connector (Streamable HTTP, no sign-in).", site: SITE, tools: TOOLS.map((t) => t.name) });
  }
  if (request.method !== "POST") return reply(rpcError(null, -32000, "Method not allowed"), 405, { Allow: "POST, GET, OPTIONS" });
  if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY) return reply(rpcError(null, -32600, "Request too large"), 413);
  // The use limit (limit.js, docs/mcp.sql): high, by address and for everyone together. Only where index.ts gives one.
  if (ctx.limit && !(await ctx.limit(request))) return reply(rpcError(null, -32000, "Too many requests to the Andra Markets server just now. Wait a minute and try again."), 429, { "Retry-After": "60" });
  let body;
  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY) return reply(rpcError(null, -32600, "Request too large"), 413);
    body = JSON.parse(raw);
  } catch (_) { return reply(rpcError(null, -32700, "Parse error"), 400); }
  if (Array.isArray(body)) {
    if (!body.length || body.length > 20) return reply(rpcError(null, -32600, "Invalid request"), 400);
    const out = [];
    for (const m of body) { const r = await rpc(m, ctx); if (r) out.push(r); }
    return out.length ? reply(out) : reply(null, 202);
  }
  const out = await rpc(body, ctx);
  return out ? reply(out) : reply(null, 202);
}
