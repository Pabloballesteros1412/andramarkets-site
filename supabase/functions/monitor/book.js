// What a reader read from a broker's file, or wrote by hand, checked field by field before it is kept.
// Plain JavaScript with no imports, so Node can test it (test/book.test.js). assets/monitor-files.js says what a book is.

const text = (s, n) => typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n) : "";
const num = (v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e13 ? v : null;
const day = (s) => typeof s === "string" && /^(19|20)\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) ? s : null;
const unit = (s) => typeof s === "string" && /^([A-Z]{3}|GBp)$/.test(s) ? s : null;

export const brokerName = (s) => { const n = text(s, 40); return n && n.toLowerCase() !== "ibkr" && !/[<>]/.test(n) ? n : ""; };

// The book with nothing in it but what is known, or null when any of it is not a book.
export function clean(b) {
  if (!b || typeof b !== "object" || !unit(b.base) || !Array.isArray(b.pos) || !Array.isArray(b.cash) || b.pos.length > 500 || b.cash.length > 20) return null;
  const cash = [], pos = [];
  for (const c of b.cash) {
    if (!Array.isArray(c) || !unit(c[0]) || num(c[1]) === null) return null;
    cash.push([c[0], c[1]]);
  }
  for (const p of b.pos) {
    const q = num(p?.q), u = unit(p?.u), n = text(p?.n, 120), s = text(p?.s, 40), i = text(p?.i, 12);
    if (!q || !u || !(n || s || i)) return null;
    for (const k of ["p", "c"]) if (p[k] != null && (num(p[k]) === null || p[k] < 0)) return null;
    pos.push({ i: /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(i) ? i : "", s, n, y: text(p.y, 20), a: /^(STK|FUND|CRYPTO|BOND|WAR|OPT)$/.test(p.a) ? p.a : "",
               u, q, p: p.p ?? null, on: day(p.on), c: p.c ?? null, d: day(p.d) });
  }
  return pos.length || cash.length ? { base: b.base, asof: day(b.asof), cash, pos } : null;
}
