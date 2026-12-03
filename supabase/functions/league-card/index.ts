// Andra Markets leagues: the Edge Function "league-card" (README, Leagues). It draws the share card of
// one player's place this week as a PNG (card.js), for the preview a social network shows of a shared
// link. Open to anyone: it shows only what the Leagues page shows of a player (their public name,
// division, place and points).
//
//   GET /functions/v1/league-card?u=<public name>
//
// The background and the typeface come from the site (assets/league-card.jpg,
// assets/fonts/inter-latin-<weight>.ttf) and are kept in memory.
import { createClient } from "jsr:@supabase/supabase-js@2";
import { encodeBase64 } from "jsr:@std/encoding@1/base64";
import { initWasm, Resvg } from "npm:@resvg/resvg-wasm@2.6.2";
import { card } from "./card.js";

const SITE = (Deno.env.get("LEAGUE_SITE") ?? "https://andramarkets.com").replace(/\/$/, "");
let kit: Promise<{ bg: string; fonts: Uint8Array[] }> | null = null;
function assets() {
  kit ??= (async () => {
    await initWasm(fetch("https://unpkg.com/@resvg/resvg-wasm@2.6.2/index_bg.wasm"));
    const get = async (path: string) => {
      const r = await fetch(SITE + path);
      if (!r.ok) throw new Error("asset " + path);
      return new Uint8Array(await r.arrayBuffer());
    };
    const [bg, ...fonts] = await Promise.all([get("/assets/league-card.jpg"), ...[400, 500, 600, 800].map((w) => get(`/assets/fonts/inter-latin-${w}.ttf`))]);
    return { bg: "data:image/jpeg;base64," + encodeBase64(bg), fonts };
  })().catch((e) => { kit = null; throw e; });
  return kit;
}

Deno.serve(async (req) => {
  try {
    const u = (new URL(req.url).searchParams.get("u") ?? "").slice(0, 24);
    if (!/^[A-Za-z0-9_.]{3,20}$/.test(u)) return new Response("No such player.", { status: 404 });
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
    const { data } = await db.rpc("league_card", { h: u });
    if (!data) return new Response("No such player.", { status: 404 });
    const { bg, fonts } = await assets();
    const png = new Resvg(card(data, bg), { font: { fontBuffers: fonts, loadSystemFonts: false, defaultFontFamily: "Inter" } }).render().asPng();
    return new Response(png, { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=600", "Access-Control-Allow-Origin": "*" } });
  } catch (e) {
    return new Response("The card could not be drawn: " + String((e as Error)?.message ?? e).slice(0, 80), { status: 500 });
  }
});
