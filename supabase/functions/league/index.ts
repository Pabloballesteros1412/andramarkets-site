// Andra Markets leagues: the Edge Function "league" of the project's Supabase (README, Leagues).
//
// A league session is an invented day of the market (session-gen.js, the same file the site serves as
// assets/session-gen.js). The server draws it from a secret kept in the database, one path for each
// player, and hands it out a minute at a time: nobody, the player included, can read a minute before
// its time has come. Every order is filled here, at the open of the first minute not yet handed out,
// so a price can never be chosen with hindsight. The score is worked out from those fills alone.
//
//   {action: "start"}                the player's session of the day begins (or is taken up again)
//   {action: "bars", from}           the bars released since `from`, and how long until the next
//   {action: "order", k, sd, q}      a fill at the server's price, or the reason it is refused
//   {action: "finish"}               the score, once the last minute is out
//   {action: "replay", handle, day}  a finished session and its fills: the player's own, or anyone's
//                                    once that league day is over
//   {action: "peek"}                 the whole of today's session: administrators only
//
// Deployed with JWT verification off: the function checks the reader's token itself.
import { createClient } from "jsr:@supabase/supabase-js@2";
import "./session-gen.js";

// deno-lint-ignore no-explicit-any
const Gen = (globalThis as any).AndraGen;
const N: number = Gen.N, DT = 1200; // 390 minutes, one every 1.2 seconds: a five-minute candle takes six seconds, a session about eight minutes
const CAP = 100000, MAXLEV = 2, RATE = 0.02 / 252, BORROW = 0.01 / 252, HALF = 0.0001, COMM = 0.0002;
const UNI: { k: string; dp: number }[] = Gen.UNI;
const IDX: Record<string, number> = Object.fromEntries(UNI.map((u, i) => [u.k, i]));

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const ETD = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });
const etDay = (ms: number) => ETD.format(ms);

type Bars = { o: number[]; h: number[]; l: number[]; c: number[]; v: number[] };
type Session = Record<string, Bars>;
type Fill = { seq: number; bar: number; k: string; sd: number; q: number; price: number };

// Random numbers nobody can guess: the keystream of AES-CTR under a key made from the day's secret.
async function stream(secret: string, label: string, count: number) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret + ":" + label));
  const key = await crypto.subtle.importKey("raw", digest, { name: "AES-CTR" }, false, ["encrypt"]);
  const buf = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-CTR", counter: new Uint8Array(16), length: 64 }, key, new Uint8Array(count * 4)));
  const view = new DataView(buf.buffer);
  let i = 0;
  return () => { if (i >= count) i = 0; return view.getUint32(4 * i++) / 4294967296; };
}
// Hybrid regime (from HYBRID_FROM on): the day's kind — how volatile it is, when the shock lands and how
// big it is — is the same for everyone, but the DIRECTION of the trend and of the news shock is drawn per
// player. So a second account no longer reveals which way the day goes, while every player still trades a
// day of the same difficulty. Days before the cutoff keep the old shared regime exactly, so sessions
// already played and their replays are unchanged. Set HYBRID_FROM to the first league day this is live for.
const HYBRID_FROM = "2026-12-15";
const regimeCache = new Map<string, unknown>();
async function regimeOf(seed: string, day: string, player: string) {
  const id = day + ":" + player, hit = regimeCache.get(id);
  if (hit) return hit;
  // deno-lint-ignore no-explicit-any
  const G: any = Gen.regime(await stream(seed, "day", 64));
  if (day >= HYBRID_FROM) {
    const r = await stream(seed, "sign:" + player, 8);
    G.trend = Math.abs(G.trend) * (r() < 0.5 ? -1 : 1);
    if (G.news) G.news.size = Math.abs(G.news.size) * (r() < 0.5 ? -1 : 1);
  }
  if (regimeCache.size > 200) regimeCache.delete(regimeCache.keys().next().value as string);
  regimeCache.set(id, G);
  return G;
}

const made = new Map<string, Session>();
// The day's kind is the same for everyone; the direction and the path are the player's own.
async function session(seed: string, day: string, player: string): Promise<Session> {
  const id = day + ":" + player, hit = made.get(id);
  if (hit) return hit;
  const s: Session = Gen.session(null, await stream(seed, "path:" + player, 220000), await regimeOf(seed, day, player));
  if (made.size > 40) made.delete(made.keys().next().value as string);
  made.set(id, s);
  return s;
}

// The account after the fills made up to bar `upto` (those of that bar included), marked at `mark`.
function ledger(fills: Fill[], S: Session, upto: number, close: boolean) {
  const pos: Record<string, number> = {};
  let cash = CAP, n = 0;
  const list = fills.slice().sort((a, b) => a.seq - b.seq);
  for (let d = 0; d <= upto && d < N; d++) {
    for (; n < list.length && list[n].bar <= d; n++) {
      const f = list[n];
      cash -= f.sd * f.q * f.price + Math.max(1, f.q * f.price * COMM);
      const u = (pos[f.k] ?? 0) + f.sd * f.q;
      pos[f.k] = Math.abs(u) < 1e-9 ? 0 : u;
    }
    if (d === upto && !close) break; // the bar is not over: no interest for it yet
    let short = 0;
    for (const k in pos) short += Math.max(0, -pos[k]) * S[k].c[d];
    cash += cash * RATE / N - short * BORROW / N;
  }
  if (close) for (const k in pos) {
    const u = pos[k]; if (!u) continue;
    const price = S[k].c[N - 1], q = Math.abs(u);
    cash -= -Math.sign(u) * q * price + Math.max(1, q * price * COMM);
    pos[k] = 0;
  }
  return { cash, pos };
}
function score(fills: Fill[], S: Session) {
  const { cash } = ledger(fills, S, N - 1, true), bm = CAP * S.SPX.c[N - 1] / S.SPX.o[0];
  return { points: Math.round((cash - bm) / CAP * 1e4) / 100, ret: Math.round((cash / CAP - 1) * 1e4) / 100 };
}
const row = (S: Session, i: number) => UNI.map((u) => { const b = S[u.k], r = (x: number) => +x.toFixed(u.dp + 2); return [r(b.o[i]), r(b.h[i]), r(b.l[i]), r(b.c[i]), b.v[i]]; });
// five-minute candles of one instrument, for a replay
const five = (b: Bars, dp: number) => { const out = []; for (let i = 0; i < N; i += 5) { let h = -Infinity, l = Infinity; for (let j = i; j < i + 5 && j < N; j++) { h = Math.max(h, b.h[j]); l = Math.min(l, b.l[j]); } out.push([b.o[i], h, l, b.c[Math.min(N - 1, i + 4)]].map((x) => +x.toFixed(dp + 1))); } return out; };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: who } = await db.auth.getUser(token);
    if (!who?.user) return json({ error: "signin" }, 401);
    const body = await req.json().catch(() => ({}));
    const { data: player } = await db.from("league_players").select("id,handle,banned").eq("user_id", who.user.id).maybeSingle();
    const now = Date.now(), day = etDay(now);
    const seedOf = async (d: string, make: boolean) => {
      let { data } = await db.from("league_days").select("seed").eq("day", d).maybeSingle();
      if (!data?.seed && make) {
        const seed = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
        if (data) await db.from("league_days").update({ seed }).eq("day", d).is("seed", null);
        else await db.from("league_days").upsert({ day: d, session_day: d, bars: N, seed }, { onConflict: "day", ignoreDuplicates: true });
        data = (await db.from("league_days").select("seed").eq("day", d).maybeSingle()).data;
      }
      return data?.seed as string | undefined;
    };
    const fillsOf = async (pid: string, d: string): Promise<Fill[]> =>
      ((await db.from("league_fills").select("seq,bar,k,sd,q,price").eq("player_id", pid).eq("day", d).order("seq")).data ?? [])
        .map((f) => ({ seq: f.seq, bar: f.bar, k: f.k, sd: f.sd, q: +f.q, price: +f.price }));
    // writes the score of a session that has run its course; true when it is written (now or before)
    const settle = async (pid: string, d: string) => {
      const seed = await seedOf(d, false);
      if (!seed) return null;
      const fl = await fillsOf(pid, d), out = score(fl, await session(seed, d, pid));
      await db.from("league_results").upsert({ player_id: pid, day: d, points: out.points, ret: out.ret, fills: fl.length }, { onConflict: "player_id,day", ignoreDuplicates: true });
      return out;
    };

    // ---- a finished session, to watch: one's own, or anyone's once its league day is over
    if (body.action === "replay") {
      const d = String(body.day ?? ""), { data: admin } = await db.from("league_admins").select("user_id").eq("user_id", who.user.id).maybeSingle();
      const { data: p } = await db.from("league_players").select("id,handle,bot,banned").eq("handle_key", String(body.handle ?? "").toLowerCase()).maybeSingle();
      if (!p || p.bot || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return json({ error: "none" }, 404);
      const { data: res } = await db.from("league_results").select("points,ret").eq("player_id", p.id).eq("day", d).maybeSingle();
      if (!res) return json({ error: "none" }, 404);
      if (!(d < day || (player && p.id === player.id) || admin)) return json({ error: "soon" }, 403);
      const seed = await seedOf(d, false);
      if (!seed) return json({ error: "none" }, 404);
      const S = await session(seed, d, p.id), fl = await fillsOf(p.id, d), syms = ["SPX", ...new Set(fl.map((f) => f.k).filter((k) => k !== "SPX"))];
      return json({ handle: p.handle, day: d, points: +res.points, ret: +res.ret, fills: fl.map((f) => ({ bar: f.bar, k: f.k, sd: f.sd, q: f.q, price: f.price })),
        bars: Object.fromEntries(syms.map((k) => [k, five(S[k], UNI[IDX[k]].dp)])) });
    }

    if (!player) return json({ error: "name" }, 400);
    if (player.banned) return json({ error: "banned" }, 403);
    const dow = new Date(day + "T12:00:00Z").getUTCDay();
    const { data: done } = await db.from("league_results").select("points,ret").eq("player_id", player.id).eq("day", day).maybeSingle();
    const { data: began } = await db.from("league_starts").select("started_at").eq("player_id", player.id).eq("day", day).maybeSingle();
    const t0 = began ? Date.parse(began.started_at) : 0;
    const released = began ? Math.max(0, Math.min(N, Math.floor((now - t0) / DT) + 1)) : 0;

    if (body.action === "peek") {
      const { data: admin } = await db.from("league_admins").select("user_id").eq("user_id", who.user.id).maybeSingle();
      if (!admin) return json({ error: "admin" }, 403);
      const S = await session((await seedOf(day, true))!, day, player.id);
      return json({ day, bars: Object.fromEntries(UNI.map((u) => [u.k, five(S[u.k], u.dp)])) });
    }
    if (body.action === "start") {
      // a session of an earlier day left unfinished is scored first, with the fills it had
      const { data: open } = await db.from("league_starts").select("day").eq("player_id", player.id).lt("day", day).order("day", { ascending: false }).limit(5);
      for (const s of open ?? []) {
        const { data: r } = await db.from("league_results").select("day").eq("player_id", player.id).eq("day", s.day).maybeSingle();
        if (!r) await settle(player.id, s.day);
      }
      if (done) return json({ error: "played", points: +done.points }, 400);
      if (dow === 0 || dow === 6) return json({ error: "closed" }, 400);
      const seed0 = (await seedOf(day, true))!;
      // the day's calendar: when the news comes, not what it says (the figures come with the bars, at their minute)
      const cal = Gen.calendar(await regimeOf(seed0, day, player.id)).map((e: { m: number; n: string; w: number; exp: string | null; prev: string | null }) => ({ m: e.m, n: e.n, w: e.w, exp: e.exp, prev: e.prev }));
      if (began && released >= N) { const out = await settle(player.id, day); return json({ error: "played", points: out?.points }, 400); }
      if (!began) await db.from("league_starts").insert({ player_id: player.id, day });
      return json({ day, dt: DT, n: began ? released : 1, fills: began ? await fillsOf(player.id, day) : [], cal });
    }
    if (!began) return json({ error: "nostart" }, 400);
    const seed = await seedOf(day, false);
    if (!seed) return json({ error: "nostart" }, 400);
    const S = await session(seed, day, player.id);

    if (body.action === "bars") {
      const from = Math.max(0, Math.min(N, Math.floor(+body.from) || 0)), bars = [];
      for (let i = from; i < released; i++) bars.push(row(S, i));
      const news = Gen.calendar(await regimeOf(seed, day, player.id)).filter((e: { m: number }) => e.m < released).map((e: { m: number; act: string | null }) => ({ m: e.m, act: e.act }));
      return json({ from, n: released, bars, news, wait: released >= N ? 0 : Math.max(60, t0 + released * DT - Date.now() + 40) });
    }
    if (body.action === "order") {
      const k = String(body.k), sd = +body.sd, q = +body.q, m = released; // the first minute nobody has seen
      if (done || m >= N) return json({ error: "closed" }, 400);
      if (!(k in IDX) || (sd !== 1 && sd !== -1) || !(q > 0 && q < 1e7)) return json({ error: "order" }, 400);
      const fl = await fillsOf(player.id, day);
      if (fl.length >= 400) return json({ error: "many" }, 400);
      const price = +(S[k].o[m] * (1 + sd * HALF)).toFixed(UNI[IDX[k]].dp + 2), L = ledger(fl, S, m, false), u0 = L.pos[k] ?? 0, u1 = u0 + sd * q;
      if (Math.abs(u1) > Math.abs(u0) + 1e-9) {
        let eq = L.cash, gross = 0;
        for (const x in L.pos) { eq += L.pos[x] * S[x].o[m]; if (x !== k) gross += Math.abs(L.pos[x]) * S[x].o[m]; }
        gross += Math.abs(u1) * S[k].o[m];
        if (eq <= 0 || gross > MAXLEV * eq + 1) return json({ error: "power" }, 400);
      }
      const seq = fl.length ? fl[fl.length - 1].seq + 1 : 1;
      const { error } = await db.from("league_fills").insert({ player_id: player.id, day, seq, bar: m, k, sd, q, price });
      if (error) return json({ error: "busy" }, 409);
      return json({ ok: true, k, sd, q, price, bar: m });
    }
    if (body.action === "finish") {
      if (done) return json({ ok: true, day, points: +done.points, ret: +done.ret });
      if (now < t0 + N * DT - 400) return json({ error: "early" }, 400);
      const out = await settle(player.id, day);
      return out ? json({ ok: true, day, ...out }) : json({ error: "server" }, 500);
    }
    return json({ error: "action" }, 400);
  } catch (e) {
    return json({ error: "server", detail: String((e as Error)?.message ?? e).slice(0, 80) }, 500);
  }
});
