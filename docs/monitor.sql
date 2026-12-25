-- Andra Markets Portfolio monitor (portfolio-monitor/): the reader's own brokers, read only.
-- Kept here so the database can be rebuilt. Safe to run again.
--
-- The page talks only to the Edge Function "monitor" (supabase/functions/monitor). The tables have row
-- level security and no policy, and the three functions below answer only the service role, so no reader's
-- browser can reach a key or another reader's holdings. The key itself (Interactive Brokers' Flex token,
-- which can fetch reports and nothing else) is kept encrypted in Supabase Vault, never in a table here, and
-- goes when the connection goes, the account's deletion included.
--
-- Open to every account since 25 Dec 2026. (The table monitor_testers, of its closed preview, is no longer read.)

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
revoke all on public.monitor_links from anon, authenticated;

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

-- Ten tries at connecting a key in an hour, for each account: the function asks Interactive Brokers from one
-- address for everybody, and must not be used to guess keys. True if this try may go on.
create table if not exists public.monitor_tries (
  user_id uuid primary key references auth.users(id) on delete cascade,
  since timestamptz not null default now(),
  n integer not null default 1
);
alter table public.monitor_tries enable row level security;
revoke all on public.monitor_tries from anon, authenticated;
create or replace function public.monitor_try(p_user uuid) returns boolean
language sql security definer set search_path = ''
as $$
  insert into public.monitor_tries as t (user_id) values (p_user)
    on conflict (user_id) do update set
      n = case when t.since < now() - interval '1 hour' then 1 else t.n + 1 end,
      since = case when t.since < now() - interval '1 hour' then now() else t.since end
    returning t.n <= 10;
$$;
revoke all on function public.monitor_try(uuid) from public, anon, authenticated;
grant execute on function public.monitor_try(uuid) to service_role;

-- The other brokers: what the reader read from a broker's file, or wrote by hand. The file is never sent here.
create table if not exists public.monitor_books (
  user_id uuid not null references auth.users(id) on delete cascade,
  broker text not null check (char_length(broker) between 1 and 40),
  kind text not null check (kind in ('file', 'hand')),
  added_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  book jsonb not null check (octet_length(book::text) <= 400000),
  primary key (user_id, broker)
);
alter table public.monitor_books enable row level security;
revoke all on public.monitor_books from anon, authenticated;
grant select, insert, update, delete on public.monitor_books to service_role;
