// Andra Markets MCP server: the Edge Function "mcp" of the project's Supabase (README, MCP server).
//
// A Model Context Protocol server anyone can add to an assistant, read-only and with no sign-in:
//   https://dykflnzntjqfrkiickfl.supabase.co/functions/v1/mcp
// All of it is in server.js, which also runs in Node for the tests (test/server.test.js).
//
// Deployed with JWT verification off: the server is public and holds no secret and no reader's data.
import { handle } from "./server.js";
import { limiter } from "./limit.js";

// The use limit counts in the project's own database (docs/mcp.sql), with the key every Edge Function is given.
const limit = limiter({ url: Deno.env.get("SUPABASE_URL"), key: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") });
const ctx = { fetch: (u: string, o?: RequestInit) => fetch(u, o), ...(limit ? { limit } : {}) };

Deno.serve((req: Request) => handle(req, ctx));
