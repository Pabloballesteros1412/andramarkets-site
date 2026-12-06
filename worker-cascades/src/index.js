/* Andra Markets cascades: the recorder behind Crypto, Liquidations (crypto/liquidations/).

   Binance gives no history of its liquidations, so this Worker listens for the site: a Durable Object
   (Listener) keeps one connection to Binance's public futures streams (every liquidation, and
   Bitcoin's mark price a second), placed in Western Europe because Binance refuses some countries,
   and kept alive by a cron trigger every minute and its own alarm. Each cascade it sees
   (src/detect.js) is stored with the closures and the price around it, the last KEEP of them.

   Routes (GET, JSON, for the site's origins):
     /cascades        the recorded cascades, newest first (summaries)
     /cascades/<id>   one cascade in full, to replay
     /status          whether the listener is connected, and when it last heard from Binance */
import { Recorder } from "./detect.js";

const STREAM = "https://fstream.binance.com/stream?streams=!forceOrder@arr/btcusdt@markPrice@1s";
const KEEP = 30;

function coin(sym) { return String(sym).replace(/(USDT|USDC|BUSD|USD)(_\d+)?$/, "").replace(/^1000+/, "").replace(/^1M/, "") || String(sym); }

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
    this.rec = new Recorder((summary, full) => this.ctx.waitUntil(this.save(summary, full)));
  }

  async save(summary, full) {
    const index = (await this.ctx.storage.get("index")) || [];
    index.unshift(summary);
    const drop = index.splice(KEEP);
    await this.ctx.storage.put("c:" + summary.id, full);
    await this.ctx.storage.put("index", index);
    if (drop.length) await this.ctx.storage.delete(drop.map((d) => "c:" + d.id));
  }

  async connect() {
    if (this.ws && Date.now() - this.heard < 90000) return;
    try { if (this.ws) this.ws.close(); } catch (e) { /* already closed */ }
    this.ws = null;
    const r = await fetch(STREAM, { headers: { Upgrade: "websocket" } });
    const ws = r.webSocket;
    if (!ws) { this.error = "Binance answered " + r.status; return; }
    ws.accept();
    this.ws = ws; this.opened = this.heard = Date.now(); this.error = "";
    ws.addEventListener("message", (m) => {
      this.heard = Date.now();
      let d; try { d = JSON.parse(m.data).data; } catch (e) { return; }
      if (!d) return;
      if (d.e === "markPriceUpdate") this.rec.price(Date.now(), +d.p);
      else if (d.e === "forceOrder" && d.o) {
        const o = d.o, q = +(o.z || o.q), ap = +(o.ap || o.p);
        this.rec.liquidation(Date.now(), o.S === "SELL" ? "L" : "S", q * ap, coin(o.s), ap);
      }
    });
    const gone = (why) => { if (this.ws === ws) { this.ws = null; this.error = why; } };
    ws.addEventListener("close", (e) => gone("closed " + (e.code || "")));
    ws.addEventListener("error", () => gone("error"));
  }

  async alarm() {
    try { await this.connect(); } catch (e) { this.error = String(e && e.message || e); }
    this.rec.tick(Date.now());
    await this.ctx.storage.setAlarm(Date.now() + 30000);
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (!(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 1000);
    if (url.pathname === "/keepalive") { try { await this.connect(); } catch (e) { this.error = String(e && e.message || e); } return json({ ok: true }, 200); }
    if (url.pathname === "/status") return json({ connected: !!this.ws, heard: this.heard || null, since: this.opened || null, error: this.error || null, active: this.rec.active ? { side: this.rec.active.side, start: this.rec.active.start } : null }, 200);
    if (url.pathname === "/cascades") return json({ cascades: (await this.ctx.storage.get("index")) || [] }, 200);
    const m = url.pathname.match(/^\/cascades\/(\d{10,15})$/);
    if (m) { const c = await this.ctx.storage.get("c:" + m[1]); return c ? json(c, 200) : json({ error: { code: "not_found" } }, 404); }
    return json({ error: { code: "not_found" } }, 404);
  }
}

function listener(env) {
  return env.LISTENER.get(env.LISTENER.idFromName("binance"), { locationHint: "weur" });
}

export default {
  async fetch(request, env) {
    const head = cors(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...head, "Access-Control-Allow-Methods": "GET", "Access-Control-Max-Age": "86400" } });
    if (request.method !== "GET") return json({ error: { code: "bad_request" } }, 405, head);
    const path = new URL(request.url).pathname.replace(/^\/api/, "");
    if (!/^\/(cascades(\/\d{10,15})?|status)$/.test(path)) return json({ error: { code: "not_found" } }, 404, head);
    const r = await listener(env).fetch("https://listener" + path);
    const body = await r.text();
    const cache = r.status !== 200 ? "no-store" : /\/\d+$/.test(path) ? "public, max-age=86400, immutable" : "public, max-age=30";
    return new Response(body, { status: r.status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache, ...head } });
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(listener(env).fetch("https://listener/keepalive"));
  },
};
