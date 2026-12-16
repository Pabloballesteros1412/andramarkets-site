/* Andra Markets cascades: the recorder behind Crypto, Liquidations (crypto/liquidations/).

   No exchange keeps a public history of its liquidations, so this Worker listens for the site: a
   Durable Object (Listener) keeps one connection to OKX's public websocket (every liquidation of its
   perpetual swaps, and Bitcoin's mark price), placed in Western Europe, kept alive by a cron trigger
   every minute and its own alarm. OKX, not Binance: Binance refuses Cloudflare's servers (it answered
   403, 6 Dec 2026); the page's live chart is still Binance's, in the reader's own browser. OKX counts
   in contracts, so the size of each contract comes from its public list of instruments. Each cascade
   it sees (src/detect.js) is stored with the closures and the price around it, the last KEEP of them.
   Every closure is also summed by coin in five-minute buckets (src/totals.js), a day of them, for the
   page's heat map.

   Routes (GET, JSON, for the site's origins):
     /cascades        the recorded cascades, newest first (summaries)
     /cascades/<id>   one cascade in full, to replay
     /totals          the dollars closed by coin, longs and shorts, over the last 1, 4, 12 and 24 hours
     /status          whether the listener is connected, and when it last heard from OKX */
import { Recorder } from "./detect.js";
import { Totals } from "./totals.js";

const STREAM = "https://ws.okx.com/ws/v5/public";
const INSTRUMENTS = "https://www.okx.com/api/v5/public/instruments?instType=SWAP";
const SUBSCRIBE = JSON.stringify({ op: "subscribe", args: [{ channel: "liquidation-orders", instType: "SWAP" }, { channel: "mark-price", instId: "BTC-USDT-SWAP" }] });
const KEEP = 30;
// OKX is smaller than Binance and pushes at most one closure per contract a second: a cascade on OKX is
// $1M of one side inside 30 seconds, and over once that side stays under $250k a 30 seconds.
export const OKX = { src: "OKX", start: 1e6, quiet: 2.5e5 };
const STALE = 60000; // OKX sometimes replays closures hours old on connecting: those are dropped

export function coin(inst) { return String(inst).split("-")[0].replace(/^1000+/, "") || String(inst); }

/* One OKX closure in dollars: linear contracts (BTC-USDT-SWAP) are ctVal coins each at the bankruptcy
   price; inverse ones (BTC-USD-SWAP) are ctVal dollars each. posSide long, or net and sold, is a long
   closed out. */
export function closure(instId, d, specs) {
  const k = specs[instId]; if (!k) return null;
  const sz = +d.sz, px = +d.bkPx; if (!(sz > 0) || !(px > 0)) return null;
  const v = k.inverse ? sz * k.val : sz * k.val * px;
  const side = d.posSide === "long" || (d.posSide === "net" && d.side === "sell") ? "L" : d.posSide === "short" || (d.posSide === "net" && d.side === "buy") ? "S" : null;
  return side ? { side, v, at: px, ts: +d.ts } : null;
}

export function specsOf(list) {
  const out = {};
  for (const i of list || []) out[i.instId] = { inverse: i.ctType === "inverse", val: (+i.ctVal || 0) * (+i.ctMult || 1) };
  return out;
}

function cors(request, env) {
  const origin = request.headers.get("Origin") || "";
  const ok = String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  return ok.includes(origin) ? { "Access-Control-Allow-Origin": origin, Vary: "Origin" } : {};
}
function json(body, status, extra) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", ...extra } });
}

export class Listener {
  constructor(ctx, env) {
    this.ctx = ctx; this.env = env; this.ws = null; this.heard = 0; this.opened = 0; this.error = "";
    this.rec = new Recorder((summary, full) => this.ctx.waitUntil(this.save(summary, full)), OKX);
    this.tot = new Totals();
    // the day's sums come back from storage before anything else is answered
    ctx.blockConcurrencyWhile(async () => {
      const kept = await ctx.storage.list({ prefix: "b:" });
      this.tot.load([...kept].map(([k, v]) => [k.slice(2), v]), await ctx.storage.get("since"));
    });
  }

  async keep() {
    const first = !(await this.ctx.storage.get("since")) && this.tot.since;
    const { put, drop } = this.tot.flush(Date.now());
    const rows = {}; for (const k in put) rows["b:" + k] = put[k];
    if (first) rows.since = this.tot.since;
    if (Object.keys(rows).length) await this.ctx.storage.put(rows);
    if (drop.length) await this.ctx.storage.delete(drop.map((k) => "b:" + k));
  }

  async save(summary, full) {
    const index = (await this.ctx.storage.get("index")) || [];
    index.unshift(summary);
    const drop = index.splice(KEEP);
    await this.ctx.storage.put("c:" + summary.id, full);
    await this.ctx.storage.put("index", index);
    if (drop.length) await this.ctx.storage.delete(drop.map((d) => "c:" + d.id));
  }

  async specs() {
    if (this.spec && Date.now() - this.specAt < 6 * 3600000) return this.spec;
    const r = await fetch(INSTRUMENTS);
    if (!r.ok) throw new Error("OKX instruments answered " + r.status);
    this.spec = specsOf((await r.json()).data); this.specAt = Date.now();
    return this.spec;
  }

  async connect() {
    if (this.ws && Date.now() - this.heard < 90000) return;
    try { if (this.ws) this.ws.close(); } catch (e) { /* already closed */ }
    this.ws = null;
    const specs = await this.specs();
    const r = await fetch(STREAM, { headers: { Upgrade: "websocket" } });
    const ws = r.webSocket;
    if (!ws) { this.error = "OKX answered " + r.status; return; }
    ws.accept();
    ws.send(SUBSCRIBE);
    this.ws = ws; this.opened = this.heard = Date.now(); this.error = "";
    const ping = setInterval(() => { try { ws.send("ping"); } catch (e) { clearInterval(ping); } }, 20000);
    ws.addEventListener("message", (m) => {
      this.heard = Date.now();
      if (m.data === "pong") return;
      let d; try { d = JSON.parse(m.data); } catch (e) { return; }
      const ch = d.arg && d.arg.channel;
      if (!d.data || !ch) return;
      const now = Date.now();
      if (ch === "mark-price") { for (const q of d.data) this.rec.price(now, +q.markPx); return; }
      if (ch !== "liquidation-orders") return;
      for (const o of d.data) for (const x of o.details || []) {
        const c = closure(o.instId, x, this.spec || specs);
        if (c && now - c.ts < STALE) { this.rec.liquidation(now, c.side, c.v, coin(o.instId), c.at); this.tot.add(now, c.side, c.v, coin(o.instId), c.at); }
      }
    });
    const gone = (why) => { clearInterval(ping); if (this.ws === ws) { this.ws = null; this.error = why; } };
    ws.addEventListener("close", (e) => gone("closed " + (e.code || "")));
    ws.addEventListener("error", () => gone("error"));
  }

  async alarm() {
    try { await this.connect(); } catch (e) { this.error = String(e && e.message || e); }
    this.rec.tick(Date.now());
    try { await this.keep(); } catch (e) { this.error = String(e && e.message || e); }
    await this.ctx.storage.setAlarm(Date.now() + 30000);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 1000);
    if (url.pathname === "/keepalive") { try { await this.connect(); } catch (e) { this.error = String(e && e.message || e); } return json({ ok: true }, 200); }
    if (url.pathname === "/status") return json({ connected: !!this.ws, heard: this.heard || null, since: this.opened || null, error: this.error || null, active: this.rec.active ? { side: this.rec.active.side, start: this.rec.active.start } : null }, 200);
    if (url.pathname === "/totals") return json(this.tot.view(Date.now()), 200);
    if (url.pathname === "/cascades") return json({ cascades: (await this.ctx.storage.get("index")) || [] }, 200);
    const m = url.pathname.match(/^\/cascades\/(\d{10,15})$/);
    if (m) { const c = await this.ctx.storage.get("c:" + m[1]); return c ? json(c, 200) : json({ error: { code: "not_found" } }, 404); }
    return json({ error: { code: "not_found" } }, 404);
  }
}

// The object keeps its first name, "binance": a new name would leave the old one waking every 30 seconds.
function listener(env) {
  return env.LISTENER.get(env.LISTENER.idFromName("binance"), { locationHint: "weur" });
}

export default {
  async fetch(request, env) {
    const head = cors(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...head, "Access-Control-Allow-Methods": "GET", "Access-Control-Max-Age": "86400" } });
    if (request.method !== "GET") return json({ error: { code: "bad_request" } }, 405, head);
    const path = new URL(request.url).pathname.replace(/^\/api/, "");
    if (!/^\/(cascades(\/\d{10,15})?|status|totals)$/.test(path)) return json({ error: { code: "not_found" } }, 404, head);
    const r = await listener(env).fetch("https://listener" + path);
    const body = await r.text();
    const cache = r.status !== 200 ? "no-store" : /\/\d+$/.test(path) ? "public, max-age=86400, immutable" : "public, max-age=30";
    return new Response(body, { status: r.status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache, ...head } });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(listener(env).fetch("https://listener/keepalive"));
  },
};
