// Interactive Brokers' Flex Web Service: what it answers, read into the few figures the Portfolio monitor
// keeps. Plain JavaScript with no imports, so Node can test it (test/flex.test.js).
// Account numbers and names are in the report and are never copied out of it.

const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const text = (s) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(\w+));/gi, (m, d, h, n) =>
  d || h ? String.fromCodePoint(Math.min(0x10ffff, parseInt(d || h, d ? 10 : 16))) : ENT[n] ?? m);

function attrs(tag) {
  const o = {};
  for (const m of tag.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) o[m[1]] = text(m[2] ?? m[3]);
  return o;
}
const tags = (xml, name) => [...xml.matchAll(new RegExp(`<${name}(?=[\\s/>])[^>]*>`, "g"))].map((m) => attrs(m[0]));
const inner = (xml, name) => (xml.match(new RegExp(`<${name}>([^<]*)</${name}>`)) || [])[1] || "";
const num = (s) => { const v = parseFloat(String(s ?? "").replace(/,/g, "")); return Number.isFinite(v) ? v : null; };
// 20261221, 2026-12-21 and either with a time after it; any other format is not guessed.
export function day(s) {
  const m = /^(\d{4})-?(\d{2})-?(\d{2})(?!\d)/.exec(String(s ?? "").trim());
  return m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= 31 ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

// Error codes as IBKR publishes them (ibkrguides.com, Flex Web Service Version 3 Error Codes). "busy" is worth
// another try; the rest needs the reader.
const CODES = { 1003: "none", 1010: "query", 1011: "account", 1012: "expired", 1013: "ip", 1014: "query", 1015: "token",
                1016: "account", 1017: "busy", 1020: "token" };
export const problemOf = (code) => CODES[code] || "busy";

// An answer that is not a report: {ref} once a report is asked for, {problem} when it fails; null for a report.
export function answer(xml) {
  if (/<FlexQueryResponse[\s>]/.test(xml)) return null;
  const code = +inner(xml, "ErrorCode");
  const ref = inner(xml, "ReferenceCode");
  if (/^\d{1,20}$/.test(ref) && inner(xml, "Status") === "Success") return { ref };
  return { problem: code ? problemOf(code) : "busy", code: code || 0 };
}

// The report as {snap}, or {problem: "report", missing: [...]} when the query lacks a section or a field.
export function read(xml) {
  const parts = xml.match(/<FlexStatement\s[\s\S]*?<\/FlexStatement>/g) || [];
  if (!parts.length) return { problem: "report", missing: ["Open Positions", "Cash Report"] };
  const missing = new Set(), pos = new Map();
  let base = null, asof = null, cash = 0;
  for (const p of parts) {
    const head = attrs(p.slice(0, p.indexOf(">") + 1));
    const b = (tags(p, "AccountInformation")[0] || {}).currency;
    if (!b) missing.add("Account Information: Currency");
    else if (base && b !== base) return { problem: "bases" };
    else base = b;
    const d = day(head.toDate);
    if (!d) missing.add("Date Format: yyyyMMdd");
    else if (!asof || d < asof) asof = d;

    const cr = tags(p, "CashReportCurrency");
    const sum = cr.find((r) => r.currency === "BASE_SUMMARY");
    const own = sum ? [sum] : cr.length && cr.every((r) => r.currency === b) ? cr.slice(0, 1) : [];
    const c = own.length ? num(own[0].endingCash) : null;
    if (c === null) missing.add("Cash Report: Currency, Ending Cash, with the base currency summary");
    else cash += c;

    if (!/<OpenPositions[\s/>]/.test(p)) { missing.add("Open Positions"); continue; }
    const rows = tags(p, "OpenPosition");
    const summary = new Set(rows.filter((r) => r.levelOfDetail !== "LOT").map((r) => r.conid || r.symbol));
    for (const r of rows) {
      const id = r.conid || r.symbol, lot = r.levelOfDetail === "LOT", opened = lot ? day(r.openDateTime) : null;
      if (!id) { missing.add("Open Positions: Symbol"); continue; }
      let h = pos.get(id);
      if (!h) pos.set(id, h = { s: r.symbol || "", n: r.description || "", x: r.listingExchange || "", a: r.assetCategory || "",
                                i: r.isin || "", u: r.currency || "", q: 0, p: num(r.markPrice), v: 0, c: 0, d: null });
      if (opened && (!h.d || opened < h.d)) h.d = opened;
      if (lot && summary.has(id)) continue;           // its summary row already counts it
      const q = num(r.position), val = num(r.positionValue), cost = num(r.costBasisMoney);
      const fx = num(r.fxRateToBase) ?? (r.currency && r.currency === b ? 1 : null);
      if (q === null || val === null || fx === null || !r.currency) {
        missing.add("Open Positions: Currency, FX Rate to Base, Quantity, Mark Price, Position Value"); continue;
      }
      // A future or a CFD is worth what it has gained, not the amount it controls; a future's gain is already in cash.
      const gain = cost === null ? null : val - cost;
      const worth = r.assetCategory === "FUT" ? 0 : r.assetCategory === "CFD" ? gain ?? 0 : val;
      h.q += q; h.v += worth * fx;
      h.c = cost === null || h.c === null || r.assetCategory === "FUT" || r.assetCategory === "CFD" ? null : h.c + cost * fx;
    }
  }
  if (missing.size) return { problem: "report", missing: [...missing] };
  const r2 = (v) => v === null ? null : Math.round(v * 100) / 100;
  return { snap: { v: 1, base, asof, cash: r2(cash),
                   pos: [...pos.values()].filter((h) => h.q).map((h) => ({ ...h, v: r2(h.v), c: r2(h.c) })) } };
}
