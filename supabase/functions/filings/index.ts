// Andra Markets Filing Analyzer: the Edge Function "filings" of the project's Supabase.
//
// The analyzer's data lives in the PRIVATE Storage bucket "filings" (moved out of the public
// repo on 13 Dec 2026, so the filings are no longer downloadable without an account). This
// function checks the reader's session and, for the accounts allowed by analyzer_access(),
// serves one file from that bucket with the service role (which bypasses the bucket's RLS).
//
//   {f: "index.json"}                       the list of companies, managers and their filings
//   {f: "INTC/0000050863-26-000011.json"}   one filing: its pages, findings and brief
//
// Write-through: if a requested file is not in the bucket yet it is fetched once from the repo's
// last public copy and stored, so the bucket fills itself the first time each file is read. Once
// the repo copy is gone this only ever runs for a genuinely missing file (→ 404).
//
// Deployed with JWT verification off: the function checks the reader's token itself.
import { createClient } from "jsr:@supabase/supabase-js@2";

const BUCKET = "filings";
// The repo's last public copy, used only to back-fill the bucket the first time a file is read.
const REPO = "https://raw.githubusercontent.com/pabloballesteros1412/andramarkets-site/";
const REFS = ["main"];
const FILE = /^(index\.json|[A-Z0-9][A-Z0-9.-]{0,11}\/[0-9]{10}-[0-9]{2}-[0-9]{6}\.json)$/;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const serve = (body: BodyInit) =>
  new Response(body, { headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "private, max-age=3600" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "signin" }, 401);
  let f = "";
  try { f = String((await req.json()).f || ""); } catch (_) { /* no body */ }
  if (!FILE.test(f)) return json({ error: "file" }, 400);

  // The reader's own session, to check who they are and whether the analyzer is open to them.
  const user = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: whom } = await user.auth.getUser();
  if (!whom || !whom.user) return json({ error: "signin" }, 401);
  const { data: ok, error } = await user.rpc("analyzer_access");
  if (error) return json({ error: "server" }, 500);
  if (ok !== true) return json({ error: "closed" }, 403);

  // The data itself comes from the private bucket, read with the service role (bypasses RLS).
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const hit = await admin.storage.from(BUCKET).download(f);
  if (hit.data) return serve(hit.data);

  // Not in the bucket yet: back-fill from the repo's last public copy, once.
  for (const ref of REFS) {
    const r = await fetch(REPO + ref + "/data/filings/" + f);
    if (r.ok) {
      const buf = new Uint8Array(await r.arrayBuffer());
      await admin.storage.from(BUCKET).upload(f, buf, { contentType: "application/json", upsert: true });
      return serve(buf);
    }
  }
  return json({ error: "missing" }, 404);
});
