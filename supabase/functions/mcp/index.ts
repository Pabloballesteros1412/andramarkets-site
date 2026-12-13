// Andra Markets MCP server: the Edge Function "mcp" of the project's Supabase (README, MCP server).
//
// A Model Context Protocol server anyone can add to an assistant, read-only and with no sign-in:
//   https://dykflnzntjqfrkiickfl.supabase.co/functions/v1/mcp
// All of it is in server.js, which also runs in Node for the tests (test/server.test.js).
//
// Deployed by .github/workflows/mcp.yml at every change merged into main, with JWT verification off:
// the server is public and holds no secret and no reader's data.
import { handle } from "./server.js";

Deno.serve((req: Request) => handle(req));
