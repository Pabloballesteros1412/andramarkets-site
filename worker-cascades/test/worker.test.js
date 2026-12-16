import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

const env = {
  ALLOWED_ORIGINS: "https://andramarkets.com",
  LISTENER: { idFromName: (n) => n, get: () => ({ fetch: async (u) => new Response(JSON.stringify({ path: new URL(u).pathname }), { status: 200 }) }) },
};
const req = (path, origin = "https://andramarkets.com", method = "GET") => new Request("https://x.workers.dev" + path, { method, headers: { Origin: origin } });

test("the site's pages may read the recordings", async () => {
  const r = await worker.fetch(req("/cascades"), env);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), "https://andramarkets.com");
  assert.equal((await r.json()).path, "/cascades");
});

test("other origins get no CORS header", async () => {
  const r = await worker.fetch(req("/cascades", "https://evil.example"), env);
  assert.equal(r.headers.get("Access-Control-Allow-Origin"), null);
});

test("one cascade is cached for a day; unknown paths are refused", async () => {
  const r = await worker.fetch(req("/api/cascades/1800000000000"), env);
  assert.match(r.headers.get("Cache-Control"), /immutable/);
  assert.equal((await worker.fetch(req("/cascades/abc"), env)).status, 404);
  assert.equal((await worker.fetch(req("/cascades", undefined, "POST"), env)).status, 405);
});

test("the sums by coin are served, and cached half a minute", async () => {
  const r = await worker.fetch(req("/totals"), env);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).path, "/totals");
  assert.equal(r.headers.get("Cache-Control"), "public, max-age=30");
});
