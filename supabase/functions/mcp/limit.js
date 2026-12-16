/* The MCP server's use limit (docs/mcp.sql): each POST is counted in the database against a salted hash
   of the caller's address, and against everyone's calls of the day. index.ts hands this to the server as
   ctx.limit. It answers true when the call may go on. If the count itself cannot be made (the database is
   slow or away), the call goes on: a limiter that is down must not take the server down with it. */

export function limiter({ url, key, fetch: f = fetch, timeout = 1500 }) {
  if (!url || !key) return null;
  return async function limit(request) {
    try {
      const ip = (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() || request.headers.get("cf-connecting-ip") || "unknown";
      const raw = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("andra-mcp|" + key.slice(-16) + "|" + ip)));
      const hash = Array.from(raw.slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
      const r = await f(url.replace(/\/+$/, "") + "/rest/v1/rpc/mcp_hit", {
        method: "POST", signal: AbortSignal.timeout(timeout),
        headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key },
        body: JSON.stringify({ p_key: hash }),
      });
      if (!r.ok) return true;
      return (await r.json()) !== false;
    } catch (_) { return true; }
  };
}
