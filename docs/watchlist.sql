-- Your watchlist (watchlist/; owner-approved mock, 20 Dec 2026: docs/proposals/watchlist.html): the
-- companies and indicators a reader follows, kept in their account. One row a company or indicator,
-- written from the browser with the reader's own session (assets/watchlist.js on the page,
-- assets/watchlist-btn.js on each company page, both through assets/league-api.js). Row-level
-- security: a reader reads, adds and deletes only their own rows; nobody else, the publishable key
-- included, can read them. At most 50 rows a reader. Deleting the account deletes the rows
-- (on delete cascade). Run it once in the SQL Editor; running it again changes nothing.
--
-- kind: 'co' for a company (ref is its Yahoo Finance symbol, as on its page: NVDA, ASML.AS, 7203.T)
--       'ind' for an indicator (ref is the watchlist's own id for it: assets/watchlist-data.js).

create table if not exists public.watchlist (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('co', 'ind')),
  ref text not null check (char_length(ref) between 1 and 40 and ref ~ '^[A-Za-z0-9.^=&:_-]+$'),
  unique (user_id, kind, ref)
);

create index if not exists watchlist_user on public.watchlist (user_id, created_at);

alter table public.watchlist enable row level security;

drop policy if exists "own watchlist: read" on public.watchlist;
drop policy if exists "own watchlist: add" on public.watchlist;
drop policy if exists "own watchlist: delete" on public.watchlist;
create policy "own watchlist: read" on public.watchlist for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own watchlist: add" on public.watchlist for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own watchlist: delete" on public.watchlist for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.watchlist from anon;
grant select, insert, delete on public.watchlist to authenticated;

-- At most 50 rows a reader: the 51st is refused with the message the page shows ("watchlist full").
create or replace function public.watchlist_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext('watchlist:' || new.user_id::text));
  if (select count(*) from public.watchlist where user_id = new.user_id) >= 50 then
    raise exception 'watchlist full' using errcode = 'P0001';
  end if;
  return new;
end $$;
revoke all on function public.watchlist_cap() from public, anon, authenticated;

drop trigger if exists watchlist_cap on public.watchlist;
create trigger watchlist_cap before insert on public.watchlist
  for each row execute function public.watchlist_cap();
