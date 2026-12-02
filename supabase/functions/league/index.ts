// Andra Markets leagues: the Edge Function "league" of the project's Supabase (README, Leagues).
//
// Two calls, both from a signed-in reader of the Trading Simulator:
//   {action: "start"}           draws the day's hidden session (once, the same for everyone) and
//                               notes that the reader began it.
//   {action: "submit", fills}   replays the reader's fills over the session's real five-minute bars
//                               and writes the score itself. A fill at a price its bar never traded,
//                               or one beyond the buying power, refuses the whole session.
//
// The bars are the ones the site publishes for the Trading Simulator (assets/simdata-intra-<market>.js);
// the arithmetic is the terminal's own (assets/terminal.js: unpack, sessions, align, fill, endDay, finish).
// Deployed with JWT verification off: the function checks the reader's token itself.
import { createClient } from "jsr:@supabase/supabase-js@2";

const SITE = (Deno.env.get("LEAGUE_SITE") ?? "https://andramarkets.com").replace(/\/$/, "");
const MARKETS: Record<string, [string, number]> = {
  SPX: ["sp500", 1000], NDX: ["nasdaq", 2500], DJI: ["dow", 5000], RUT: ["russell", 800],
  XAU: ["gold", 1500], WTI: ["oil", 60], EURUSD: ["eurusd", 1.1], BTC: ["bitcoin", 30000],
};
const CAP = 100000, MAXLEV = 2, RATE = 0.02 / 252, BORROW = 0.01 / 252, COMM = 0.0002, STEPS = 78;
const EDGE = 0.0005;      // a fill may sit this far outside its bar: the terminal's half spread and slippage
const WINDOW = 90 * 60e3; // from starting the session to sending it

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Raw = { t: number[]; o: number[]; h: number[]; l: number[]; c: number[] };
const ETD = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
const etDay = (ms: number) => ETD.format(ms);

// A market's bars out of its data file. The file is a script, and the deploy may drop the quotes around its keys.
export function parse(txt: string): Raw | null {
  const num = (k: string) => +(txt.match(new RegExp(`[{,]"?${k}"?:([0-9.e+-]+)`)) ?? [])[1];
  const str = (k: string) => ((txt.match(new RegExp(`[{,]"?${k}"?:"([^"]*)"`)) ?? [])[1] ?? "").split(",");
  const first = num("first"), scale = num("scale"), dt = str("dt"), c = str("c"), o = str("o"), h = str("h"), l = str("l");
  if (!first || !scale || c.length < 500) return null;
  const raw: Raw = { t: [], o: [], h: [], l: [], c: [] };
  let t = first * 1000;
  for (let i = 0; i < c.length; i++) {
    if (i) t += +dt[i - 1] * 6e4;
    const ci = +c[i];
    raw.t.push(t); raw.c.push(ci / scale); raw.o.push((ci + +o[i]) / scale); raw.h.push((ci + +h[i]) / scale); raw.l.push((ci + +l[i]) / scale);
  }
  return raw;
}
const cache = new Map<string, { at: number; raw: Raw }>();
async function load(key: string): Promise<Raw> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < 10 * 60e3) return hit.raw;
  const res = await fetch(`${SITE}/assets/simdata-intra-${key}.js`, { headers: { "User-Agent": "andra-league" } });
  if (!res.ok) throw new Error("data " + key);
  const raw = parse(await res.text());
  if (!raw) throw new Error("data " + key);
  cache.set(key, { at: Date.now(), raw });
  return raw;
}
// whole sessions among the bars: runs of one New York day with 70 bars or more
export function sessions(R: Raw) {
  const out: { i: number; n: number; day: string }[] = [];
  let i = 0;
  while (i < R.t.length) {
    const d = etDay(R.t[i]); let j = i;
    while (j < R.t.length && etDay(R.t[j]) === d) j++;
    if (j - i >= 70) out.push({ i, n: j - i, day: d });
    i = j;
  }
  return out;
}
// One market on the session's bars (the S&P 500's), rebased as the terminal rebases it.
export function align(r: Raw, R: Raw, start: number, days: number, base: number) {
  const W0 = Math.min(260, start), o: number[] = [], h: number[] = [], l: number[] = [], c: number[] = [], n = r.t.length;
  let q = -1;
  for (let i = start - W0; i < start + days; i++) {
    const T = R.t[i];
    while (q + 1 < n && r.t[q + 1] <= T) q++;
    if (q >= 0 && r.t[q] === T) { o.push(r.o[q]); h.push(r.h[q]); l.push(r.l[q]); c.push(r.c[q]); }
    else { const pc = q >= 0 ? r.c[q] : r.o[0]; o.push(pc); h.push(pc); l.push(pc); c.push(pc); }
  }
  for (let i = 1; i < c.length; i++) if (h[i] === l[i] && c[i] !== c[i - 1]) { o[i] = c[i - 1]; h[i] = Math.max(o[i], c[i]); l[i] = Math.min(o[i], c[i]); }
  const f = base / (W0 > 0 ? c[W0 - 1] : o[0]);
  return { o: o.slice(W0).map((x) => x * f), h: h.slice(W0).map((x) => x * f), l: l.slice(W0).map((x) => x * f), c: c.slice(W0).map((x) => x * f) };
}
function rng(seed: number) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(x: string) { let h = 2166136261; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

type Fill = { d: number; k: string; sd: number; q: number; price: number; tag?: string };

// The score of a list of fills over a session, or the reason it is refused.
export function replay(fills: Fill[], D: Record<string, { o: number[]; h: number[]; l: number[]; c: number[] }>, days: number) {
  const pos: Record<string, number> = {};
  let cash = CAP, last = 0;
  const list = fills.slice();
  while (list.length && list[list.length - 1].tag === "CLOSE") list.pop(); // the close is the server's to make
  for (const f of list) {
    if (!Number.isInteger(f.d) || f.d < last || f.d >= days) return { error: "order" };
    if (!D[f.k] || (f.sd !== 1 && f.sd !== -1)) return { error: "market" };
    if (!(f.q > 0 && f.q < 1e7 && f.price > 0 && Number.isFinite(f.q) && Number.isFinite(f.price))) return { error: "size" };
    last = f.d;
  }
  let n = 0;
  for (let d = 0; d < days; d++) {
    for (; n < list.length && list[n].d === d; n++) {
      const f = list[n], g = D[f.k];
      if (f.price < g.l[d] * (1 - EDGE) || f.price > g.h[d] * (1 + EDGE)) return { error: "price", at: n };
      const u0 = pos[f.k] ?? 0, u1 = u0 + f.sd * f.q;
      if (Math.abs(u1) > Math.abs(u0) + 1e-9) {
        // buying power, marked at the bar's close: the terminal marks inside the bar, so some room is left
        let eq = cash, gross = 0;
        for (const k in pos) { eq += pos[k] * D[k].c[d]; if (k !== f.k) gross += Math.abs(pos[k]) * D[k].c[d]; }
        gross += Math.abs(u1) * g.c[d];
        if (eq <= 0 || gross > MAXLEV * eq * 1.15 + 1) return { error: "power", at: n };
      }
      cash -= f.sd * f.q * f.price + Math.max(1, f.q * f.price * COMM);
      pos[f.k] = Math.abs(u1) < 1e-9 ? 0 : u1;
    }
    let short = 0;
    for (const k in pos) short += Math.max(0, -pos[k]) * D[k].c[d];
    cash += cash * RATE / STEPS - short * BORROW / STEPS;
  }
  for (const k in pos) {
    const u = pos[k]; if (!u) continue;
    const price = D[k].c[days - 1], q = Math.abs(u);
    cash -= -Math.sign(u) * q * price + Math.max(1, q * price * COMM);
  }
  const bm = CAP * D.SPX.c[days - 1] / D.SPX.o[0];
  const points = (cash - bm) / CAP * 100, ret = (cash / CAP - 1) * 100;
  if (!Number.isFinite(points) || Math.abs(points) > 80) return { error: "result" };
  return { points: Math.round(points * 100) / 100, ret: Math.round(ret * 100) / 100, fills: list.length };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = await db.auth.getUser(token);
    if (!who?.user) return json({ error: "signin" }, 401);
    const body = await req.json().catch(() => ({}));
    const { data: player } = await db.from("league_players").select("id").eq("user_id", who.user.id).maybeSingle();
    if (!player) return json({ error: "name" }, 400);

    const now = Date.now(), day = etDay(now);
    const dow = new Date(day + "T12:00:00Z").getUTCDay();
    if (dow === 0 || dow === 6) return json({ error: "closed" }, 400);
    const { data: done } = await db.from("league_results").select("points").eq("player_id", player.id).eq("day", day).maybeSingle();
    if (done) return json({ error: "played", points: done.points }, 400);

    // the day's session: drawn once from the sessions at least five days old, then kept
    const R = await load("sp500"), S = sessions(R);
    let { data: drawn } = await db.from("league_days").select("session_day,bars").eq("day", day).maybeSingle();
    if (!drawn) {
      const cut = etDay(now - 5 * 864e5), old = S.filter((x) => x.day <= cut).length || S.length;
      if (!old) return json({ error: "data" }, 503);
      const s = S[Math.floor(rng(hash("andra-league-" + day))() * old)];
      await db.from("league_days").upsert({ day, session_day: s.day, bars: s.n }, { onConflict: "day", ignoreDuplicates: true });
      drawn = (await db.from("league_days").select("session_day,bars").eq("day", day).maybeSingle()).data;
    }
    const sess = S.find((x) => x.day === drawn!.session_day);
    if (!sess) return json({ error: "data" }, 503);

    const { data: began } = await db.from("league_starts").select("started_at").eq("player_id", player.id).eq("day", day).maybeSingle();
    if (body.action === "start") {
      if (began && now - Date.parse(began.started_at) > WINDOW) return json({ error: "late" }, 400);
      if (!began) await db.from("league_starts").insert({ player_id: player.id, day });
      return json({ day, session: sess.day, bars: sess.n });
    }
    if (body.action !== "submit") return json({ error: "action" }, 400);
    if (!began) return json({ error: "nostart" }, 400);
    if (now - Date.parse(began.started_at) > WINDOW) return json({ error: "late" }, 400);
    const fills: Fill[] = Array.isArray(body.fills) ? body.fills.slice(0, 600) : [];
    const D: Record<string, { o: number[]; h: number[]; l: number[]; c: number[] }> = {};
    for (const sym of new Set(["SPX", ...fills.map((f) => String(f?.k))])) {
      const m = MARKETS[sym];
      if (!m) return json({ error: "market" }, 400);
      D[sym] = align(sym === "SPX" ? R : await load(m[0]), R, sess.i, sess.n, m[1]);
    }
    const out = replay(fills.map((f) => ({ d: f.d, k: String(f.k), sd: f.sd, q: +f.q, price: +f.price, tag: f.tag })), D, sess.n);
    if ("error" in out) return json(out, 400);
    const { error } = await db.from("league_results").insert({ player_id: player.id, day, points: out.points, ret: out.ret, fills: out.fills });
    if (error) return json({ error: "played" }, 400);
    return json({ ok: true, day, points: out.points, ret: out.ret });
  } catch (e) {
    return json({ error: "server", detail: String((e as Error)?.message ?? e).slice(0, 80) }, 500);
  }
});
