-- Andra Markets Portfolio monitor (portfolio-monitor/): the reader's own broker accounts, read only.
-- Kept here so the database can be rebuilt. Safe to run again.
--
-- The page talks only to the Edge Function "monitor" (supabase/functions/monitor). The tables have row
-- level security and no policy, and the functions below answer only the service role, so no reader's
-- browser can reach a key or another reader's holdings. The keys themselves (Interactive Brokers' Flex
-- token, which can fetch reports and nothing else, and SnapTrade's secret for the other brokers) are kept
-- encrypted in Supabase Vault, never in a table here, and go when the connection goes, the account's deletion
-- included.
--
-- A closed preview: only the accounts in monitor_testers may use it. Add one by hand:
--   insert into public.monitor_testers (user_id) select id from auth.users where email = '...';

create table if not exists public.monitor_testers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.monitor_testers enable row level security;

create table if not exists public.monitor_links (
  user_id uuid primary key references auth.users(id) on delete cascade,
  broker text not null default 'ibkr' check (broker = 'ibkr'),
  query_id text not null check (query_id ~ '^[0-9]{1,12}$'),
  secret_id uuid not null,
  connected_at timestamptz not null default now(),
  tried_at timestamptz,                -- the last time the broker was asked
  read_at timestamptz,                 -- the last time it answered with a report
  problem text,                        -- why the last try failed, or null
  snapshot jsonb check (snapshot is null or octet_length(snapshot::text) <= 1000000)
);
alter table public.monitor_links enable row level security;
revoke all on public.monitor_testers, public.monitor_links from anon, authenticated;

create or replace function public.monitor_forget_key() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin delete from vault.secrets where id = old.secret_id; return old; end $$;
revoke all on function public.monitor_forget_key() from public, anon, authenticated;
drop trigger if exists monitor_forget_key on public.monitor_links;
create trigger monitor_forget_key after delete on public.monitor_links
  for each row execute function public.monitor_forget_key();

-- Keep a key, in place of the one before it. Another query may be another account: its old report goes.
create or replace function public.monitor_keep(p_user uuid, p_token text, p_query text) returns void
language plpgsql security definer set search_path = ''
as $$
declare s uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('monitor:' || p_user::text, 0));
  select secret_id into s from public.monitor_links where user_id = p_user;
  if s is null then
    s := vault.create_secret(p_token, 'monitor:' || p_user::text, 'Portfolio monitor');
    insert into public.monitor_links (user_id, query_id, secret_id) values (p_user, p_query, s);
  else
    perform vault.update_secret(s, p_token);
    update public.monitor_links set problem = null, tried_at = null,
      snapshot = case when query_id = p_query then snapshot end,
      read_at = case when query_id = p_query then read_at end, query_id = p_query where user_id = p_user;
  end if;
end $$;

-- The key, for one try. No row if the broker was asked less than 30 seconds ago (IBKR limits each token).
create or replace function public.monitor_key(p_user uuid) returns table (token text, query_id text)
language plpgsql security definer set search_path = ''
as $$
begin
  return query
    with t as (update public.monitor_links l set tried_at = now()
               where l.user_id = p_user and (l.tried_at is null or l.tried_at < now() - interval '30 seconds')
               returning l.secret_id, l.query_id)
    select s.decrypted_secret, t.query_id from t join vault.decrypted_secrets s on s.id = t.secret_id;
end $$;

revoke all on function public.monitor_keep(uuid, text, text), public.monitor_key(uuid) from public, anon, authenticated;
grant execute on function public.monitor_keep(uuid, text, text), public.monitor_key(uuid) to service_role;
grant select, insert, update, delete on public.monitor_links to service_role;
grant select on public.monitor_testers to service_role;

-- Every other broker comes through SnapTrade, which signs the reader in and gives read-only access. One row a
-- reader: a random name for them there (never their address or their id here), the secret that opens it, kept in
-- the Vault, the connections and the last holdings read from each.
create table if not exists public.monitor_hub (
  user_id uuid primary key references auth.users(id) on delete cascade,
  hub_user text not null unique check (hub_user ~ '^[0-9a-f-]{36}$'),
  secret_id uuid not null,
  agreed_at timestamptz not null default now(),   -- the reader accepted SnapTrade's terms
  tried_at timestamptz,
  links jsonb not null default '[]' check (octet_length(links::text) <= 2000000)
);
-- Readers to delete at SnapTrade too: the row goes with the account here, so its name there waits in this list
-- until the function has asked for it. It says nothing about who it was.
create table if not exists public.monitor_gone (
  hub_user text primary key,
  since timestamptz not null default now()
);
alter table public.monitor_hub enable row level security;
alter table public.monitor_gone enable row level security;
revoke all on public.monitor_hub, public.monitor_gone from anon, authenticated;

create or replace function public.monitor_forget_hub() returns trigger
language plpgsql security definer set search_path = ''
as $$ begin
  delete from vault.secrets where id = old.secret_id;
  insert into public.monitor_gone (hub_user) values (old.hub_user) on conflict do nothing;
  return old;
end $$;
revoke all on function public.monitor_forget_hub() from public, anon, authenticated;
drop trigger if exists monitor_forget_hub on public.monitor_hub;
create trigger monitor_forget_hub after delete on public.monitor_hub
  for each row execute function public.monitor_forget_hub();

-- Keep a new reader's secret. False if another tab got there first: the caller then drops the one it made.
create or replace function public.monitor_hub_keep(p_user uuid, p_hub text, p_secret text) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('monitor-hub:' || p_user::text, 0));
  if exists (select 1 from public.monitor_hub where user_id = p_user) then return false; end if;
  insert into public.monitor_hub (user_id, hub_user, secret_id)
    values (p_user, p_hub, vault.create_secret(p_secret, 'monitor-hub:' || p_hub, 'Portfolio monitor'));
  return true;
end $$;

-- The secret. With p_try it counts as a reading, and there is no row within a minute of the last one.
create or replace function public.monitor_hub_key(p_user uuid, p_try boolean) returns table (hub_user text, secret text, links jsonb)
language plpgsql security definer set search_path = ''
as $$
begin
  if p_try then
    update public.monitor_hub h set tried_at = now()
      where h.user_id = p_user and (h.tried_at is null or h.tried_at < now() - interval '1 minute');
    if not found then return; end if;
  end if;
  return query select h.hub_user, s.decrypted_secret, h.links
    from public.monitor_hub h join vault.decrypted_secrets s on s.id = h.secret_id where h.user_id = p_user;
end $$;

revoke all on function public.monitor_hub_keep(uuid, text, text), public.monitor_hub_key(uuid, boolean) from public, anon, authenticated;
grant execute on function public.monitor_hub_keep(uuid, text, text), public.monitor_hub_key(uuid, boolean) to service_role;
grant select, insert, update, delete on public.monitor_hub, public.monitor_gone to service_role;
