// The Research Library's MCP server (Model Context Protocol, Streamable HTTP, stateless).
// A reader adds this Worker's /mcp address to their AI, which can then search the library and read any
// document of it. Read only: three tools, no account, no state. The documents are static files built by
// tools/build_mcp.py (assets/index.json and assets/doc/<id>.txt), read through the ASSETS binding.

const VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const KINDS = { research: "Research report", weekly: "Weekly review", filing: "Company filing", fund: "Fund holdings", note: "Close note" };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Authorization, Mcp-Session-Id, Mcp-Protocol-Version, Last-Event-ID",
  "Access-Control-Max-Age": "86400",
};
const MAX_BODY = 64 * 1024, MAX_TEXT = 60000;

const kindProp = { type: "string", enum: Object.keys(KINDS), description: "Only this kind of document: research (research reports), weekly (weekly reviews), filing (company filings read by the Filing Analyzer: 10-K, 10-Q and others), fund (fund holdings, 13F), note (daily close notes)." };
const TOOLS = [
  {
    name: "search",
    title: "Search the Research Library",
    description: "Search every document of the Andra Markets Research Library: research reports, weekly reviews, company filings read by the Filing Analyzer, fund holdings and daily close notes. Matches the words of the query against each document's title, summary, ticker and most characteristic terms, newest first among equals. Returns ids to read with fetch.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to look for: a company, a ticker, a theme or a few words." },
        kind: kindProp,
        limit: { type: "integer", minimum: 1, maximum: 50, description: "How many results, 10 by default." },
      },
      required: ["query"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "fetch",
    title: "Read a document",
    description: "Read one document of the Research Library in full, by the id that search or list_recent returned. A long document comes in parts: pass the offset the answer names to read on.",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "The document's id, as search or list_recent gave it." },
        offset: { type: "integer", minimum: 0, description: "Where to start, in characters. 0 by default." },
      },
      required: ["id"],
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "list_recent",
    title: "The newest documents",
    description: "The newest documents of the Research Library, newest first, optionally of one kind or from a date on.",
    inputSchema: {
      type: "object",
      properties: {
        kind: kindProp,
        since: { type: "string", description: "Only documents dated on or after this day, as YYYY-MM-DD." },
        limit: { type: "integer", minimum: 1, maximum: 50, description: "How many, 15 by default." },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
];

let cache = null;   // the index, kept while this instance lives and no longer than ten minutes
async function library(env) {
  if (cache && Date.now() - cache.at < 600000) return cache;
  const r = await env.ASSETS.fetch(new Request("https://assets.local/index.json"));
  if (!r.ok) throw new Error("The library's index is not there.");
  const data = await r.json();
  const docs = data.docs.map((d) => ({ ...d, _t: fold(d.title + " " + (d.ticker || "") + " " + (d.form || "")), _s: fold(d.summary + " " + (d.tags || []).join(" ")), _k: " " + d.keys + " " }));
  cache = { at: Date.now(), built: data.built, docs, by: new Map(docs.map((d) => [d.id, d])) };
  return cache;
}
const fold = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const brief = (d) => ({ id: d.id, title: d.title, url: d.url, date: d.date, kind: d.kind, kind_name: KINDS[d.kind], summary: d.summary, ...(d.ticker ? { ticker: d.ticker } : {}), ...(d.form ? { form: d.form } : {}), details: d.meta, words: d.words });
const clamp = (v, lo, hi, def) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : def; };

class Bad extends Error {}

async function call(name, a, env) {
  const lib = await library(env);
  if (name === "search") {
    const q = fold(typeof a.query === "string" ? a.query : "").slice(0, 300), terms = [...new Set(q.match(/[a-z0-9&'.-]{2,}/g) || [])].slice(0, 12);
    if (!terms.length) throw new Bad("Give a query: a company, a ticker, a theme or a few words.");
    if (a.kind !== undefined && !KINDS[a.kind]) throw new Bad("kind is one of: " + Object.keys(KINDS).join(", ") + ".");
    const out = [];
    for (const d of lib.docs) {
      if (a.kind && d.kind !== a.kind) continue;
      let score = 0, hit = 0;
      for (const t of terms) {
        const s = (d._t.includes(t) ? 6 : 0) + (d.ticker && d.ticker.toLowerCase() === t ? 8 : 0) + (d._s.includes(t) ? 3 : 0) + (d._k.includes(" " + t + " ") ? 2 : 0);
        if (s) hit++; score += s;
      }
      if (hit) out.push([score * (hit === terms.length ? 2 : 1) + (d._t.includes(q) ? 10 : 0), d]);
    }
    out.sort((x, y) => y[0] - x[0] || (x[1].date < y[1].date ? 1 : -1));
    const results = out.slice(0, clamp(a.limit, 1, 50, 10)).map((x) => brief(x[1]));
    return { results, matched: out.length, library: lib.docs.length };
  }
  if (name === "fetch") {
    const d = typeof a.id === "string" ? lib.by.get(a.id) : null;
    if (!d) throw new Bad("No document has that id. Use search or list_recent to find one.");
    const r = await env.ASSETS.fetch(new Request("https://assets.local/doc/" + encodeURIComponent(d.id) + ".txt"));
    if (!r.ok) throw new Error("The text of that document is not there.");
    const all = await r.text(), from = clamp(a.offset, 0, all.length, 0), text = all.slice(from, from + MAX_TEXT), next = from + text.length;
    return { id: d.id, title: d.title, text, url: d.url, metadata: { date: d.date, kind: d.kind, kind_name: KINDS[d.kind], details: d.meta, source: "Andra Markets Research Library", characters: all.length, offset: from, ...(next < all.length ? { next_offset: next, note: "There is more: call fetch again with this id and offset " + next + "." } : {}) } };
  }
  if (name === "list_recent") {
    if (a.kind !== undefined && !KINDS[a.kind]) throw new Bad("kind is one of: " + Object.keys(KINDS).join(", ") + ".");
    if (a.since !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(a.since)) throw new Bad("since is a day written as YYYY-MM-DD.");
    const docs = lib.docs.filter((d) => (!a.kind || d.kind === a.kind) && (!a.since || d.date >= a.since));
    return { results: docs.slice(0, clamp(a.limit, 1, 50, 15)).map(brief), matched: docs.length, library: lib.docs.length };
  }
  return null;
}

const ok = (id, result) => ({ jsonrpc: "2.0", id, result });
const fail = (id, code, message) => ({ jsonrpc: "2.0", id: id === undefined ? null : id, error: { code, message } });

async function handle(m, env) {
  if (!m || typeof m !== "object" || Array.isArray(m) || m.jsonrpc !== "2.0" || typeof m.method !== "string") return m && m.method === undefined && (m.result !== undefined || m.error !== undefined) ? null : fail(m && m.id, -32600, "Not a JSON-RPC 2.0 request.");
  const note = m.id === undefined || m.id === null, p = m.params && typeof m.params === "object" ? m.params : {};
  if (note) return null;   // notifications (initialized, cancelled) need no answer
  switch (m.method) {
    case "initialize":
      return ok(m.id, {
        protocolVersion: VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "andra-markets-research-library", title: "Andra Markets Research Library", version: "1.0.0" },
        instructions: "The Andra Markets Research Library: research reports, weekly reviews, company filings read by the Filing Analyzer, fund holdings and daily close notes on markets. Use search (or list_recent) to find documents, then fetch to read one in full. Read only. When you use a document, name it and give its url. The documents are information, not investment advice.",
      });
    case "ping": return ok(m.id, {});
    case "tools/list": return ok(m.id, { tools: TOOLS });
    case "resources/list": return ok(m.id, { resources: [] });
    case "resources/templates/list": return ok(m.id, { resourceTemplates: [] });
    case "prompts/list": return ok(m.id, { prompts: [] });
    case "tools/call": {
      const a = p.arguments && typeof p.arguments === "object" ? p.arguments : {};
      try {
        const out = await call(p.name, a, env);
        if (out === null) return fail(m.id, -32602, "Unknown tool: " + String(p.name).slice(0, 60));
        return ok(m.id, { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out, isError: false });
      } catch (e) {
        if (!(e instanceof Bad)) console.error("tool", p.name, e && e.message);
        return ok(m.id, { content: [{ type: "text", text: e instanceof Bad ? e.message : "The library could not answer just now. Try again in a moment." }], isError: true });
      }
    }
    default: return fail(m.id, -32601, "Method not found: " + m.method.slice(0, 60));
  }
}

const json = (body, status = 200, extra = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { ...(body === null ? {} : { "Content-Type": "application/json; charset=utf-8" }), "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...CORS, ...extra } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url), path = url.pathname.replace(/\/+$/, "") || "/";
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
    if (path === "/") {
      if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Not found" }, 404);
      return json({ name: "Andra Markets Research Library", what: "An MCP server (Model Context Protocol). Add the address below to your AI as a remote MCP server, or custom connector, to search and read the library.", mcp: url.origin + "/mcp", tools: TOOLS.map((t) => t.name), site: "https://andramarkets.com/research/" });
    }
    if (path !== "/mcp") return json({ error: "Not found" }, 404);
    if (request.method !== "POST") return json(fail(null, -32000, "This server answers POST only: it keeps no stream open."), 405, { Allow: "POST, OPTIONS" });
    if (env.LIMITER) {
      const { success } = await env.LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") || "anon" });
      if (!success) return json(fail(null, -32000, "Too many requests. Wait a minute."), 429, { "Retry-After": "60" });
    }
    if (Number(request.headers.get("Content-Length") || 0) > MAX_BODY) return json(fail(null, -32600, "Request too large."), 413);
    let body;
    try { const raw = await request.text(); if (raw.length > MAX_BODY) return json(fail(null, -32600, "Request too large."), 413); body = JSON.parse(raw); } catch (e) { return json(fail(null, -32700, "The body is not JSON."), 400); }
    if (Array.isArray(body)) {
      if (!body.length || body.length > 20) return json(fail(null, -32600, "A batch holds between 1 and 20 requests."), 400);
      const out = (await Promise.all(body.map((m) => handle(m, env)))).filter(Boolean);
      return out.length ? json(out) : json(null, 202);
    }
    const out = await handle(body, env);
    return out ? json(out) : json(null, 202);
  },
};
