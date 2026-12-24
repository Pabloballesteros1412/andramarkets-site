// Andra Markets Portfolio monitor: the Edge Function "monitor" of the project's Supabase.
//
// It reads a reader's Interactive Brokers account through the Flex Web Service, which returns reports the
// reader defined at IBKR and takes no orders, and keeps what the reader took from another broker's file or
// wrote by hand (the file itself is read in the browser and never sent). docs/monitor.sql holds the tables.
//
//   {action: "state"}                      what is kept: the connection, the last report and the other brokers
//   {action: "connect", token, query}      try a key and a query, and keep them if IBKR takes them
//   {action: "refresh"}                    ask IBKR for a new report
//   {action: "disconnect"}                 delete the connection, its key and its report
//   {action: "save", broker, kind, book}   keep another broker's holdings, in place of what it had
//   {action: "delete", broker}             delete them
//
// Deployed with JWT verification off: the function checks the reader's token itself.
// The key travels to IBKR in the address, as IBKR requires: never log an address or a fetch error here.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { answer, read } from "./flex.js";
import { brokerName, clean } from "./book.js";

const FLEX = "https://ndcdyn.interactivebrokers.com/AccountManagement/FlexWebService/";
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "signin" }, 401);
  if (+(req.headers.get("content-length") || 0) > 400000) return json({ error: "size" }, 413);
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
    const { data: l, error } = await db.from("monitor_links").select("connected_at, read_at, tried_at, problem, snapshot").eq("user_id", uid).maybeSingle();
    const { data: books, error: e2 } = await db.from("monitor_books").select("broker, kind, changed_at, book").eq("user_id", uid).order("added_at");
    if (error || e2) return json({ error: "server" }, 500);
    return json({ books: books.map((k) => ({ n: k.broker, kind: k.kind, on: k.changed_at, book: k.book })), link: l ? { connected: l.connected_at, read: l.read_at, tried: l.tried_at, problem: l.problem } : null, snap: l?.snapshot || null, ...extra });
  };
  const settle = async (token: string, ref: string) => {
    const r = await report(token, ref) as { snap?: unknown; problem?: string; missing?: string[] };
    const { error } = await db.from("monitor_links").update(r.snap ? { snapshot: r.snap, read_at: new Date().toISOString(), problem: null } : { problem: r.problem }).eq("user_id", uid);
    if (error) return json({ error: "server" }, 500);
    return state(r.missing ? { missing: r.missing } : {});
  };

  if (b.action === "state") return state();
  if (b.action === "disconnect") {
    const { error } = await db.from("monitor_links").delete().eq("user_id", uid);
    return error ? json({ error: "server" }, 500) : state();
  }
  if (b.action === "save") {
    const broker = brokerName(b.broker), book = clean(b.book), kind = b.kind === "file" ? "file" : "hand";
    if (!broker || !book) return json({ error: "book" }, 400);
    const { data: had, error: e1 } = await db.from("monitor_books").select("broker").eq("user_id", uid);
    if (e1) return json({ error: "server" }, 500);
    if (had.length >= 20 && !had.some((k) => k.broker === broker)) return json({ error: "many" }, 400);
    const { error } = await db.from("monitor_books").upsert({ user_id: uid, broker, kind, book, changed_at: new Date().toISOString() });
    return error ? json({ error: "server" }, 500) : state();
  }
  if (b.action === "delete") {
    const { error } = await db.from("monitor_books").delete().eq("user_id", uid).eq("broker", brokerName(b.broker));
    return error ? json({ error: "server" }, 500) : state();
  }
  if (b.action === "connect") {
    const token = String(b.token || "").trim(), query = String(b.query || "").trim();
    if (!/^[0-9A-Za-z]{10,100}$/.test(token)) return json({ error: "token" }, 400);
    if (!/^[0-9]{1,12}$/.test(query)) return json({ error: "query" }, 400);
    const a = answer(await flex("SendRequest", token, query));
    if (!a?.ref) return json({ error: a?.problem || "busy" }, 422);       // nothing is kept
    const { error } = await db.rpc("monitor_keep", { p_user: uid, p_token: token, p_query: query });
    if (error) return json({ error: "server" }, 500);
    return settle(token, a.ref);
  }
  if (b.action === "refresh") {
    const { data: k, error } = await db.rpc("monitor_key", { p_user: uid });
    if (error) return json({ error: "server" }, 500);
    if (!k?.length) return state();                                       // no connection, or asked a moment ago
    const a = answer(await flex("SendRequest", k[0].token, k[0].query_id));
    if (a?.ref) return settle(k[0].token, a.ref);
    await db.from("monitor_links").update({ problem: a?.problem || "busy" }).eq("user_id", uid);
    return state();
  }
  return json({ error: "action" }, 400);
});
