// Andra Markets Filing Analyzer: the Edge Function "filings" of the project's Supabase.
//
// The analyzer's data (data/filings in the repository) is not published with the site, which carries
// no data files. This function hands a file to a signed-in reader who may open the analyzer: while it
// is a preview, the accounts listed in public.analyzer_testers (the database's analyzer_access()).
//
//   {f: "index.json"}                 the list of companies, managers and their filings
//   {f: "INTC/0000050863-26-000011.json"}   one filing: its pages, findings and brief
//
// Deployed with JWT verification off: the function checks the reader's token itself.
import { createClient } from "jsr:@supabase/supabase-js@2";

const REPO = "https://raw.githubusercontent.com/pabloballesteros1412/andramarkets-site/";
// The site's branch first; the branch the analyzer was built on until it is merged.
const REFS = ["main", "claude/serene-hamilton-pu02tc"];
const FILE = /^(index\.json|[A-Z0-9][A-Z0-9.-]{0,11}\/[0-9]{10}-[0-9]{2}-[0-9]{6}\.json)$/;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const auth = req.headers.get("Authorization") || "";
  if (!auth.startsWith("Bearer ")) return json({ error: "signin" }, 401);
  let f = "";
  try { f = String((await req.json()).f || ""); } catch (_) { /* no body */ }
  if (!FILE.test(f)) return json({ error: "file" }, 400);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: auth } } });
  const { data: user } = await db.auth.getUser();
  if (!user || !user.user) return json({ error: "signin" }, 401);
  const { data: ok, error } = await db.rpc("analyzer_access");
  if (error) return json({ error: "server" }, 500);
  if (ok !== true) return json({ error: "closed" }, 403);

  for (const ref of REFS) {
    const r = await fetch(REPO + ref + "/data/filings/" + f);
    if (r.ok) return new Response(r.body, { headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": "private, max-age=3600" } });
  }
  return json({ error: "missing" }, 404);
});
