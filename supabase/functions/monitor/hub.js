// SnapTrade: signing a request, and its answers read into the few figures the Portfolio monitor keeps.
// Plain JavaScript with no imports, so Node can test it (test/hub.test.js).
// docs.snaptrade.com: request-signatures, openapi.yaml.

const canon = (v) => v === null || typeof v !== "object" ? JSON.stringify(v)
  : Array.isArray(v) ? `[${v.map(canon).join(",")}]`
  : `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}`;

// HMAC-SHA256 of the body, the path and the query exactly as sent, in base64.
export async function sign(path, query, body, key) {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const text = canon({ content: body && Object.keys(body).length ? body : null, path, query });
  return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(text)))));
}

// The brokers a reader can choose, from SnapTrade's own list: open ones that can be read, without the practice
// accounts, and without Interactive Brokers, which is asked directly. "how" is what signing in takes there.
const HOW = { OAUTH: "site", TOKEN: "key", UNOFFICIAL_API: "password" };
export function brokers(list) {
  return (Array.isArray(list) ? list : []).filter((b) => b && b.enabled && !b.maintenance_mode && b.slug &&
      !/PAPER|PRACTICE|AGENTIC|-SIM$|^INTERACTIVE-BROKERS/.test(b.slug) && (b.authorization_types || []).some((a) => a.type === "read"))
    .map((b) => ({ id: b.slug, n: String(b.display_name || b.name), how: HOW[b.authorization_types.find((a) => a.type === "read").auth_type] || "site" }))
    .sort((a, b) => a.n.localeCompare(b.n, "en"));
}

const num = (s) => { const v = s === null || s === undefined || s === "" ? NaN : Number(s); return Number.isFinite(v) ? v : null; };
const KIND = { stock: "STK", adr: "STK", preferred_stock: "STK", cef: "STK", etf: "STK", mutualfund: "FUND", option: "OPT", future_option: "FOP",
               future: "FUT", cfd: "CFD", crypto: "CRYPTO", bond: "BOND" };

// One account's positions and balances: {asof, cash: [[currency, amount]], pos}, each in its own currency; or null
// when the broker reported no cash, because a total without it would be wrong.
export function account(positions, balances) {
  if (!Array.isArray(positions?.results) || !Array.isArray(balances?.cash)) return null;
  const cash = balances.cash.map((c) => [c.currency, num(c.amount)]).filter((c) => c[0] && c[1] !== null);
  const pos = [];
  for (const r of positions.results) {
    const i = r.instrument || {}, a = KIND[i.kind] || "OTHER", q = num(r.units), p = num(r.price), avg = num(r.cost_basis), u = r.currency || i.currency || "";
    if (!q) continue;
    const m = a === "OPT" || a === "FOP" ? num(i.multiplier) ?? (a === "OPT" ? 100 : null) : 1;
    const full = p === null || m === null ? null : q * p * m, paid = avg === null || m === null || !avg ? null : q * avg * m;
    // A money market fund the broker already counts as cash would be there twice.
    if (r.cash_equivalent && full !== null && cash.some((c) => c[0] === u && c[1] >= full - 0.01)) continue;
    pos.push({ s: String(i.raw_symbol || i.symbol || "").slice(0, 60), y: String(i.symbol || "").slice(0, 60), n: String(i.description || i.symbol || "").slice(0, 120),
               x: i.exchange || "", a, e: i.kind === "etf" ? 1 : 0, u, q, p,
               // A future's gain is already in cash, and a CFD is worth what it has gained.
               v: a === "FUT" ? 0 : a === "CFD" ? (full === null || paid === null ? null : full - paid) : full,
               c: a === "FUT" || a === "CFD" ? null : paid });
  }
  const days = [positions.data_freshness?.as_of, balances.data_freshness?.as_of].map((d) => String(d || "").slice(0, 10)).filter((d) => /^\d{4}-\d\d-\d\d$/.test(d)).sort();
  return { asof: days[0] || null, cash, pos };
}

// The ECB's daily reference rates: units of each currency to the euro.
export function rates(xml) {
  const o = { EUR: 1 };
  for (const m of String(xml).matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) if (+m[2] > 0) o[m[1]] = +m[2];
  return o.USD ? o : null;
}

// Every connection as one portfolio in one currency: Interactive Brokers' base if there is one, else the currency
// most of the money is in. What has no price or no rate cannot be added up, and is named instead.
export function whole(flex, links, fx) {
  const read = (links || []).filter((l) => l.snap);
  if (!flex && !read.length) return null;
  if (!read.length) return { ...flex, left: [], pos: flex.pos.map((p) => ({ ...p, b: "Interactive Brokers" })) };
  if (!fx) return null;
  const eur = (v, u) => u === "GBX" || u === "GBp" ? v / 100 / fx.GBP : fx[u] ? v / fx[u] : null;
  let base = flex && fx[flex.base] ? flex.base : null;
  if (!base) {
    const w = {};
    const add = (u, v) => { const k = u === "GBX" || u === "GBp" ? "GBP" : u, e = eur(v || 0, u); if (e !== null) w[k] = (w[k] || 0) + Math.abs(e); };
    for (const l of read) { l.snap.cash.forEach((c) => add(c[0], c[1])); l.snap.pos.forEach((p) => add(p.u, p.v)); }
    base = Object.keys(w).sort((a, b) => w[b] - w[a])[0] || "EUR";
  }
  const to = (v, u) => { if (v === null) return null; const e = eur(v, u); return e === null ? null : Math.round(e * fx[base] * 100) / 100; };
  const out = { v: 1, base, asof: null, cash: 0, pos: [], left: [] };
  const day = (d) => { if (d && (!out.asof || d < out.asof)) out.asof = d; };
  if (flex) {
    if (fx[flex.base]) {
      day(flex.asof); out.cash += to(flex.cash, flex.base);
      flex.pos.forEach((p) => out.pos.push({ ...p, v: to(p.v, flex.base), c: to(p.c, flex.base), b: "Interactive Brokers" }));
    } else out.left.push(`Interactive Brokers (${flex.base})`);
  }
  for (const l of read) {
    day(l.snap.asof);
    for (const [u, v] of l.snap.cash) { const x = to(v, u); if (x === null) out.left.push(`${u} cash at ${l.n}`); else out.cash += x; }
    for (const p of l.snap.pos) {
      const v = to(p.v, p.u);
      if (v === null) out.left.push(`${p.n || p.s} at ${l.n}`); else out.pos.push({ ...p, v, c: to(p.c, p.u), b: l.n });
    }
  }
  out.cash = Math.round(out.cash * 100) / 100;
  out.asof ||= new Date().toISOString().slice(0, 10);
  return out;
}
