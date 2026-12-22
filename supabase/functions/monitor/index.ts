// Andra Markets Portfolio monitor: the Edge Function "monitor" of the project's Supabase.
//
// It reads a reader's broker accounts, and can do nothing else in them. Interactive Brokers is asked directly,
// through the Flex Web Service, which returns reports the reader defined there (flex.js). Every other broker comes
// through SnapTrade, always as a read-only connection (hub.js), once the project has the secrets
// SNAPTRADE_CLIENT_ID and SNAPTRADE_CONSUMER_KEY. docs/monitor.sql holds the tables and the keys' vault.
//
//   {action: "state"}                      what is kept: the connections, and the holdings of all of them together
//   {action: "brokers"}                    the brokers that can be connected now
//   {action: "connect", token, query}      Interactive Brokers: try a key and a query, and keep them if it takes them
//   {action: "link", broker} or {.., id}   any other: the address where SnapTrade signs the reader in, or in again
//   {action: "refresh"}                    ask every broker again
//   {action: "disconnect", id}             delete a connection, its key and its holdings, here and at SnapTrade
//
// Deployed with JWT verification off: the function checks the reader's token itself.
// Keys travel in addresses, as both services require: never log an address or a fetch error here.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { answer, read } from "./flex.js";
import { account, brokers, rates, sign, whole } from "./hub.js";

const FLEX = "https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService/";
const HUB = "https://api.snaptrade.com", BACK = "https://andramarkets.com/portfolio-monitor/";
const CLIENT = Deno.env.get("SNAPTRADE_CLIENT_ID") || "", KEY = Deno.env.get("SNAPTRADE_CONSUMER_KEY") || "";
const IBKR = { id: "ibkr", n: "Interactive Brokers", how: "report" };
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function flex(call: string, token: string, q: string): Promise<string> {
  try {
    const r = await fetch(`${FLEX}${call}?${new URLSearchParams({ t: token, q, v: "3" })}`,
      { headers: { "User-Agent": "Deno/2" }, redirect: "error", signal: AbortSignal.timeout(25000) });
    if (!r.ok || +(r.headers.get("content-length") || 0) > 2e7) return "";
    return await r.text();
  } catch (_) { return ""; }
}

// A report takes IBKR a few seconds to write: ask for it, then collect it.
async function report(token: string, ref: string) {
  for (const wait of [3000, 5000, 8000, 10000, 10000]) {
    await sleep(wait);
    const xml = await flex("GetStatement", token, ref);
    const a = answer(xml);
    if (!a) return read(xml);
    if (a.problem !== "busy") return a;
  }
  return { problem: "busy" };
}

/* SnapTrade ------------------------------------------------------------------ */

type Who = { hub_user: string; secret: string };
type Link = { id: string; n: string; on: string; read: string | null; problem: string | null; snap: Record<string, unknown> | null };

// status 0 when it did not answer.
// deno-lint-ignore no-explicit-any
async function hub(method: string, path: string, q: Record<string, string> = {}, body?: Record<string, unknown>): Promise<{ status: number; j: any }> {
  try {
    const query = new URLSearchParams({ ...q, clientId: CLIENT, timestamp: String(Math.floor(Date.now() / 1000)) }).toString();
    const r = await fetch(`${HUB}${path}?${query}`, {
      method, redirect: "error", signal: AbortSignal.timeout(30000), body: body ? JSON.stringify(body) : undefined,
      headers: { Signature: await sign(path, query, body || null, KEY), ...(body ? { "Content-Type": "application/json" } : {}) },
    });
    return { status: r.status, j: await r.json().catch(() => null) };
  } catch (_) { return { status: 0, j: null }; }
}
const as = (k: Who) => ({ userId: k.hub_user, userSecret: k.secret });

// One connection's accounts, or why they could not be read.
async function accounts(k: Who, id: string): Promise<{ snap?: Record<string, unknown>; problem?: string }> {
  const a = await hub("GET", `/connections/${id}/accounts`, as(k));
  if (a.status !== 200 || !Array.isArray(a.j?.results)) return { problem: "busy" };
  if (!a.j.results.length) return { problem: "first" };
  // deno-lint-ignore no-explicit-any
  const own = a.j.results.filter((x: any) => x.kind === "investment" && !x.is_paper && (!x.status || x.status === "open"));
  if (!own.length) return { problem: "empty" };
  // deno-lint-ignore no-explicit-any
  if (own.some((x: any) => x.sync_status && x.sync_status.positions === null)) return { problem: "first" };
  // deno-lint-ignore no-explicit-any
  const got = await Promise.all(own.map(async (x: any) => {
    const [p, b] = await Promise.all([hub("GET", `/accounts/${x.id}/positions/all`, as(k)), hub("GET", `/accounts/${x.id}/balances/v2`, as(k))]);
    return p.status === 200 && b.status === 200 ? account(p.j, b.j) : null;
  }));
  if (got.some((g) => !g)) return { problem: "busy" };
  // deno-lint-ignore no-explicit-any
  const all = got as any[];
  return { snap: { asof: all.map((g) => g.asof).filter(Boolean).sort()[0] || null, cash: all.flatMap((g) => g.cash), pos: all.flatMap((g) => g.pos) } };
}
async function readHub(k: Who, before: Link[]): Promise<Link[]> {
  const list = await hub("GET", "/authorizations", as(k));
  if (list.status !== 200 || !Array.isArray(list.j)) return before.map((l) => ({ ...l, problem: l.problem === "expired" ? "expired" : "busy" }));
  // deno-lint-ignore no-explicit-any
  return await Promise.all(list.j.filter((c: any) => UUID.test(c.id)).slice(0, 20).map(async (c: any) => {
    const old = before.find((l) => l.id === c.id);
    const l: Link = { id: c.id, n: String(c.brokerage?.display_name || c.brokerage?.name || "Broker").slice(0, 60), on: c.created_date, read: old?.read || null, problem: null, snap: old?.snap || null };
    if (c.disabled) return { ...l, problem: "expired" };
    const r = await accounts(k, c.id);
    return r.snap ? { ...l, snap: r.snap, read: new Date().toISOString() } : { ...l, problem: r.problem! };
  }));
}

let list: { at: number; b: unknown[] } | null = null;
async function choices() {
  if (!CLIENT || !KEY) return [IBKR];
  if (!list || Date.now() - list.at > 36e5) {
    try {
      const r = await fetch(`${HUB}/brokerages`, { signal: AbortSignal.timeout(15000) });
      const b = r.ok ? brokers(await r.json()) : [];
      if (b.length) list = { at: Date.now(), b };
    } catch (_) { /* the last list, or none */ }
  }
  return [IBKR, ...(list?.b || [])];
}
let ecb: { at: number; r: Record<string, number> } | null = null;
async function money() {
  if (!ecb || Date.now() - ecb.at > 216e5) {
    try {
      const r = rates(await (await fetch("https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml", { signal: AbortSignal.timeout(15000) })).text());
      if (r) ecb = { at: Date.now(), r };
    } catch (_) { /* the last rates, or none */ }
  }
  return ecb?.r || null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "signin" }, 401);
  let b: Record<string, unknown> = {};
  try { b = (await req.json()) || {}; } catch (_) { /* no body */ }

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: who } = await db.auth.getUser(auth.slice(7));
  const uid = who?.user?.id;
  if (!uid) return json({ error: "signin" }, 401);
  const { data: may, error } = await db.from("monitor_testers").select("user_id").eq("user_id", uid).maybeSingle();
  if (error) return json({ error: "server" }, 500);
  if (!may) return json({ error: "closed" }, 403);

  const state = async (extra = {}) => {
    const [f, h] = await Promise.all([
      db.from("monitor_links").select("connected_at, read_at, tried_at, problem, snapshot").eq("user_id", uid).maybeSingle(),
      db.from("monitor_hub").select("links, tried_at").eq("user_id", uid).maybeSingle()]);
    if (f.error || h.error) return json({ error: "server" }, 500);
    const l = f.data, more = (h.data?.links || []) as Link[];
    const links = [...(l ? [{ id: "ibkr", n: IBKR.n, on: l.connected_at, read: l.read_at, tried: l.tried_at, problem: l.problem }] : []),
      ...more.map((x) => ({ id: x.id, n: x.n, on: x.on, read: x.read, tried: h.data!.tried_at, problem: x.problem }))];
    const some = more.some((x) => x.snap), fx = some ? await money() : null;
    return json({ links, snap: whole(l?.snapshot || null, more, fx), ...(some && !fx ? { rates: false } : {}), ...extra });
  };
  // Readers whose row here is gone are deleted at SnapTrade too. What fails waits for the next call.
  const sweep = async () => {
    if (!CLIENT || !KEY) return;
    const { data } = await db.from("monitor_gone").select("hub_user").limit(5);
    for (const g of data || []) {
      const r = await hub("DELETE", "/snapTrade/deleteUser", { userId: g.hub_user });
      if (r.status === 200 || r.status === 404) await db.from("monitor_gone").delete().eq("hub_user", g.hub_user);
    }
  };
  const hubKey = async (mark: boolean) => {
    const { data, error } = await db.rpc("monitor_hub_key", { p_user: uid, p_try: mark });
    return error ? { error } : { k: data?.[0] as (Who & { links: Link[] }) | undefined };
  };
  const settle = async (token: string, ref: string) => {
    const r = await report(token, ref) as { snap?: unknown; problem?: string; missing?: string[] };
    const { error } = await db.from("monitor_links").update(r.snap ? { snapshot: r.snap, read_at: new Date().toISOString(), problem: null } : { problem: r.problem }).eq("user_id", uid);
    if (error) throw error;
    return r.missing;
  };

  if (b.action === "state") {
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil(sweep());
    return state();
  }
  if (b.action === "brokers") return json({ brokers: await choices() });
  if (b.action === "disconnect") {
    if (b.id === "ibkr") {
      const { error } = await db.from("monitor_links").delete().eq("user_id", uid);
      return error ? json({ error: "server" }, 500) : state();
    }
    const { k, error } = await hubKey(false);
    if (error) return json({ error: "server" }, 500);
    const id = String(b.id || "");
    if (!k || !k.links.some((l) => l.id === id)) return state();
    const r = await hub("DELETE", `/connection/${id}`, as(k));
    if (r.status !== 200 && r.status !== 404) return json({ error: "busy" }, 502);
    const rest = k.links.filter((l) => l.id !== id);
    const { error: e } = rest.length ? await db.from("monitor_hub").update({ links: rest }).eq("user_id", uid) : await db.from("monitor_hub").delete().eq("user_id", uid);
    if (e) return json({ error: "server" }, 500);
    await sweep();
    return state();
  }
  if (b.action === "link") {
    if (!CLIENT || !KEY) return json({ error: "hub" }, 503);
    let { k, error } = await hubKey(false);
    if (error) return json({ error: "server" }, 500);
    const again = b.id === undefined ? "" : String(b.id), broker = String(b.broker || "");
    if (again ? !k?.links.some((l) => l.id === again) : !(await choices()).some((x) => (x as { id: string }).id === broker && broker !== "ibkr")) return json({ error: "broker" }, 400);
    if (!k) {
      if (b.agreed !== true) return json({ error: "agree" }, 400);
      const made = await hub("POST", "/snapTrade/registerUser", {}, { userId: crypto.randomUUID() });
      if (made.status !== 200 || !made.j?.userSecret) return json({ error: "hub" }, 502);
      const kept = await db.rpc("monitor_hub_keep", { p_user: uid, p_hub: made.j.userId, p_secret: made.j.userSecret });
      if (kept.error || !kept.data) await hub("DELETE", "/snapTrade/deleteUser", { userId: made.j.userId });
      if (kept.error) return json({ error: "server" }, 500);
      ({ k, error } = await hubKey(false));
      if (error || !k) return json({ error: "server" }, 500);
    }
    const r = await hub("POST", "/snapTrade/login", as(k), { ...(again ? { reconnect: again } : { broker }), connectionType: "read", customRedirect: BACK, immediateRedirect: true, darkMode: true });
    const to = String(r.j?.redirectURI || "");
    if (r.status !== 200 || !/^https:\/\/([a-z0-9-]+\.)*snaptrade\.com\//.test(to)) return json({ error: "hub" }, 502);
    await db.from("monitor_hub").update({ tried_at: null }).eq("user_id", uid);   // so the way back reads at once
    return json({ to });
  }
  if (b.action === "connect") {
    const token = String(b.token || "").trim(), query = String(b.query || "").trim();
    if (!/^[0-9A-Za-z]{10,100}$/.test(token)) return json({ error: "token" }, 400);
    if (!/^[0-9]{1,12}$/.test(query)) return json({ error: "query" }, 400);
    const a = answer(await flex("SendRequest", token, query));
    if (!a?.ref) return json({ error: a?.problem || "busy" }, 422);       // nothing is kept
    const { error } = await db.rpc("monitor_keep", { p_user: uid, p_token: token, p_query: query });
    if (error) return json({ error: "server" }, 500);
    try {
      const missing = await settle(token, a.ref);
      return state(missing ? { missing } : {});
    } catch (_) { return json({ error: "server" }, 500); }
  }
  if (b.action === "refresh") {
    let missing: string[] | undefined;
    const direct = async () => {
      const { data: k, error } = await db.rpc("monitor_key", { p_user: uid });
      if (error) throw error;
      if (!k?.length) return;                                             // no connection, or asked a moment ago
      const a = answer(await flex("SendRequest", k[0].token, k[0].query_id));
      if (a?.ref) missing = await settle(k[0].token, a.ref);
      else await db.from("monitor_links").update({ problem: a?.problem || "busy" }).eq("user_id", uid);
    };
    const others = async () => {
      if (!CLIENT || !KEY) return;
      const { k, error } = await hubKey(true);
      if (error) throw error;
      if (!k) return;
      const { error: e } = await db.from("monitor_hub").update({ links: await readHub(k, k.links) }).eq("user_id", uid);
      if (e) throw e;
    };
    const done = await Promise.allSettled([direct(), others()]);
    if (done.every((d) => d.status === "rejected")) return json({ error: "server" }, 500);
    return state(missing ? { missing } : {});
  }
  return json({ error: "action" }, 400);
});
