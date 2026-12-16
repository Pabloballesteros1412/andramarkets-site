import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const DOCS = [
  { id: "2026-1-apple-services", kind: "research", title: "Apple: The Services Machine", date: "2026-12-01", summary: "Why services carry the margin.", tags: ["equities"], url: "https://andramarkets.com/research/pdf/2026-1-apple-services.pdf", meta: "6 pages, PDF", words: 3, keys: "iphone services margin buyback" },
  { id: "AAPL-0001", kind: "filing", title: "Apple Inc.: 10-K, period to 26 September 2026", date: "2026-11-03", summary: "Net sales up 15%.", tags: ["filings"], ticker: "AAPL", form: "10-K", url: "https://andramarkets.com/analyzer/?t=AAPL", meta: "25 findings", words: 2, keys: "sales china buyback" },
  { id: "note-2026-12-14", kind: "note", title: "Dollar hits fresh highs", date: "2026-12-14", summary: "The S&P 500 fell.", tags: ["notes"], url: "https://andramarkets.com/reports/2026-12-14/", meta: "Close note", words: 2, keys: "dollar vix treasury" },
].sort((a, b) => (a.date < b.date ? 1 : -1));   // the index comes newest first
const TEXT = { "2026-1-apple-services": "x".repeat(70000), "AAPL-0001": "Apple brief.", "note-2026-12-14": "Dollar note." };
const env = { ASSETS: { fetch: async (r) => {
  const p = new URL(r.url).pathname;
  if (p === "/index.json") return new Response(JSON.stringify({ built: "2026-12-16", docs: DOCS }));
  const m = p.match(/^\/doc\/(.+)\.txt$/); const t = m && TEXT[decodeURIComponent(m[1])];
  return t === undefined || t === null ? new Response("no", { status: 404 }) : new Response(t);
} } };
const post = (body, path = "/mcp") => worker.fetch(new Request("https://x.workers.dev" + path, { method: "POST", headers: { "Content-Type": "application/json" }, body: typeof body === "string" ? body : JSON.stringify(body) }), env);
const rpc = async (method, params, id = 1) => (await post({ jsonrpc: "2.0", id, method, params })).json();
const tool = async (name, args) => { const r = await rpc("tools/call", { name, arguments: args }); return { r: r.result, out: r.result.isError ? null : JSON.parse(r.result.content[0].text) }; };

test("it introduces itself and speaks the version asked for", async () => {
  const r = await rpc("initialize", { protocolVersion: "2025-03-26", capabilities: {}, clientInfo: { name: "t", version: "1" } });
  assert.equal(r.result.protocolVersion, "2025-03-26");
  assert.ok(r.result.capabilities.tools);
  assert.equal((await rpc("initialize", { protocolVersion: "1999-01-01" })).result.protocolVersion, "2025-06-18");
});

test("a notification gets 202 and no body", async () => {
  const r = await post({ jsonrpc: "2.0", method: "notifications/initialized" });
  assert.equal(r.status, 202);
  assert.equal(await r.text(), "");
});

test("it lists three read-only tools", async () => {
  const r = await rpc("tools/list");
  assert.deepEqual(r.result.tools.map((t) => t.name), ["search", "fetch", "list_recent"]);
  assert.ok(r.result.tools.every((t) => t.annotations.readOnlyHint === true && t.inputSchema.type === "object"));
});

test("search finds by title, ticker and characteristic terms, and filters by kind", async () => {
  let { out } = await tool("search", { query: "apple" });
  assert.deepEqual(out.results.map((d) => d.id).sort(), ["2026-1-apple-services", "AAPL-0001"]);
  ({ out } = await tool("search", { query: "AAPL" }));
  assert.equal(out.results[0].id, "AAPL-0001");
  ({ out } = await tool("search", { query: "vix" }));
  assert.equal(out.results[0].id, "note-2026-12-14");
  ({ out } = await tool("search", { query: "apple", kind: "filing" }));
  assert.deepEqual(out.results.map((d) => d.id), ["AAPL-0001"]);
  assert.equal((await tool("search", { query: "zzzz" })).out.results.length, 0);
});

test("a bad argument is a tool error, not a crash", async () => {
  assert.equal((await tool("search", { query: "" })).r.isError, true);
  assert.equal((await tool("search", { query: "apple", kind: "secret" })).r.isError, true);
  assert.equal((await tool("fetch", { id: "../index" })).r.isError, true);
  assert.equal((await tool("fetch", { id: 5 })).r.isError, true);
  assert.equal((await tool("list_recent", { since: "yesterday" })).r.isError, true);
  assert.equal((await rpc("tools/call", { name: "delete_everything", arguments: {} })).error.code, -32602);
});

test("fetch reads a document, and a long one in parts", async () => {
  let { out } = await tool("fetch", { id: "AAPL-0001" });
  assert.equal(out.text, "Apple brief.");
  assert.equal(out.url, "https://andramarkets.com/analyzer/?t=AAPL");
  ({ out } = await tool("fetch", { id: "2026-1-apple-services" }));
  assert.equal(out.text.length, 60000);
  assert.equal(out.metadata.next_offset, 60000);
  ({ out } = await tool("fetch", { id: "2026-1-apple-services", offset: 60000 }));
  assert.equal(out.text.length, 10000);
  assert.equal(out.metadata.next_offset, undefined);
});

test("list_recent is newest first and takes a kind and a day", async () => {
  let { out } = await tool("list_recent", {});
  assert.deepEqual(out.results.map((d) => d.id), ["note-2026-12-14", "2026-1-apple-services", "AAPL-0001"]);
  ({ out } = await tool("list_recent", { since: "2026-12-01", kind: "note" }));
  assert.deepEqual(out.results.map((d) => d.id), ["note-2026-12-14"]);
});

test("the wire: bad JSON, unknown methods, other paths and other verbs", async () => {
  assert.equal((await post("{nope")).status, 400);
  assert.equal((await rpc("files/delete")).error.code, -32601);
  assert.equal((await post({ id: 1, method: "ping" })).status, 200);
  assert.equal((await (await post({ id: 1, method: "ping" })).json()).error.code, -32600);
  assert.equal((await post({ jsonrpc: "2.0", id: 1, method: "ping" }, "/other")).status, 404);
  const get = await worker.fetch(new Request("https://x.workers.dev/mcp"), env);
  assert.equal(get.status, 405);
  const pre = await worker.fetch(new Request("https://x.workers.dev/mcp", { method: "OPTIONS" }), env);
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("Access-Control-Allow-Origin"), "*");
  assert.equal((await post("x".repeat(70000))).status, 413);
  const batch = await (await post([{ jsonrpc: "2.0", id: 1, method: "ping" }, { jsonrpc: "2.0", method: "notifications/initialized" }])).json();
  assert.equal(batch.length, 1);
});

test("a limiter that says no gets 429", async () => {
  const r = await worker.fetch(new Request("https://x.workers.dev/mcp", { method: "POST", body: "{}" }), { ...env, LIMITER: { limit: async () => ({ success: false }) } });
  assert.equal(r.status, 429);
});
