-- The MCP server's use limit (supabase/functions/mcp/, README, MCP server). Applied 16 Dec 2026.
--
-- The server is public and has no sign-in, so the only thing to count by is the caller's address. The
-- address itself is never stored: the function is handed a salted hash of it. Many readers share one
-- address (an assistant's own servers call on behalf of all its users), so the limits are high:
--   300 calls a minute and 10,000 a day for one address, and 60,000 a day for everyone together,
--   which keeps a month under the Edge Function invocations of the plan.
-- To change them, change the defaults below and run this file again.

create table if not exists public.mcp_hits (
  key text not null,
  win timestamptz not null,
  n integer not null default 0,
  primary key (key, win)
);
alter table public.mcp_hits enable row level security;   -- no policy: only the function below touches it

create or replace function public.mcp_hit(p_key text, p_minute integer default 300, p_day integer default 10000, p_all integer default 60000)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  m timestamptz := date_trunc('minute', now());
  d timestamptz := date_trunc('day', now());
  nm integer; nd integer; na integer;
begin
  if p_key is null or length(p_key) < 8 or length(p_key) > 80 then return true; end if;
  insert into public.mcp_hits as h (key, win, n) values ('all', d, 1)
    on conflict (key, win) do update set n = h.n + 1 returning n into na;
  insert into public.mcp_hits as h (key, win, n) values ('m:' || p_key, m, 1)
    on conflict (key, win) do update set n = h.n + 1 returning n into nm;
  insert into public.mcp_hits as h (key, win, n) values ('d:' || p_key, d, 1)
    on conflict (key, win) do update set n = h.n + 1 returning n into nd;
  if random() < 0.01 then delete from public.mcp_hits where win < now() - interval '2 days'; end if;
  return nm <= p_minute and nd <= p_day and na <= p_all;
end $$;

revoke all on function public.mcp_hit(text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.mcp_hit(text, integer, integer, integer) to service_role;
revoke all on table public.mcp_hits from anon, authenticated;
