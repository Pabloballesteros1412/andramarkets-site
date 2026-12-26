// Andra Markets Market Map: the Edge Function "map-alerts" of the project's Supabase.
//
// It writes to the readers who follow a place on the map (docs/market-map.sql) when something happens there.
//
//   {action: "run", events, straits}   what is happening now, from the workflow (tools/map_alerts.py), with the header
//                                      x-alerts-key equal to the secret MAP_ALERTS_KEY. Each thing is told once.
//   {action: "stop", key}              the link at the foot of every email: deletes all that reader follows.
//
// Secrets: MAP_ALERTS_KEY (32 characters or more), BREVO_API_KEY, and optionally ALERTS_FROM and SITE_URL.
// Deployed with JWT verification off: "run" checks its key and "stop" the proof in the link. Never log an address.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { clean, letter, news } from "./mail.js";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "no-store" } });
const env = (k: string) => Deno.env.get(k) || "";
const text = new TextEncoder();

async function proof(uid: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", text.encode(env("MAP_ALERTS_KEY")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = await crypto.subtle.sign("HMAC", k, text.encode(`stop:${uid}`));
  return [...new Uint8Array(s)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (env("MAP_ALERTS_KEY").length < 32) return json({ error: "closed" }, 503);
  if (+(req.headers.get("content-length") || 0) > 400000) return json({ error: "size" }, 413);
  let b: Record<string, unknown> = {};
  try { b = (await req.json()) || {}; } catch (_) { /* no body */ }
  const db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });

  if (b.action === "stop") {
    const m = /^([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(String(b.key || ""));
    if (!m || !same(m[2], await proof(m[1]))) return json({ error: "key" }, 403);
    const { error } = await db.from("map_follows").delete().eq("user_id", m[1]);
    return error ? json({ error: "server" }, 500) : json({ ok: true });
  }
  if (b.action !== "run") return json({ error: "action" }, 400);
  if (!same(req.headers.get("x-alerts-key") || "", env("MAP_ALERTS_KEY"))) return json({ error: "key" }, 403);
  if (!env("BREVO_API_KEY")) return json({ error: "closed" }, 503);

  // Told is told: kept for sixty days, longer than any event lasts here.
  await db.from("map_alerts").delete().lt("sent_at", new Date(Date.now() - 60 * 864e5).toISOString());
  const all = async (table: string, cols: string, last: string) => {
    const out: Record<string, unknown>[] = [];
    for (let i = 0; ; i += 1000) {
      const { data, error } = await db.from(table).select(cols).order("user_id").order("place").order(last).range(i, i + 999);
      if (error) throw new Error(table);
      out.push(...(data as unknown as Record<string, unknown>[]));
      if (!data || data.length < 1000) return out;
    }
  };
  let sent = 0, failed = 0;
  try {
    const follows = await all("map_follows", "user_id, place, name, lon, lat, lang", "created_at");
    const seen = new Set((await all("map_alerts", "user_id, place, event", "event")).map((a) => `${a.user_id} ${a.place} ${a.event}`));
    const site = env("SITE_URL") || "https://andramarkets.com";
    for (const [uid, items] of news(follows, clean(b), seen)) {
      const { data } = await db.auth.admin.getUserById(uid);
      if (!data?.user?.email || !data.user.email_confirmed_at) continue;
      // Written down first: a failure loses one email rather than sending the same one every half hour.
      const { error } = await db.from("map_alerts").insert(items.map((i) => ({ user_id: uid, place: i.place, event: i.event })));
      if (error) { failed++; continue; }
      const m = letter(items, `${site}/market-map/#stop=${uid}.${await proof(uid)}`, site);
      const r = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", signal: AbortSignal.timeout(15000), headers: { "api-key": env("BREVO_API_KEY"), "Content-Type": "application/json" },
        body: JSON.stringify({ sender: { name: "Andra Markets", email: env("ALERTS_FROM") || "no-reply@andramarkets.com" }, to: [{ email: data.user.email }], subject: m.subject, htmlContent: m.html, textContent: m.text }),
      }).catch(() => null);
      if (r?.ok) sent++; else failed++;
      await r?.body?.cancel();
    }
  } catch (_) { return json({ error: "server", sent, failed }, 500); }
  return json({ ok: true, sent, failed });
});
