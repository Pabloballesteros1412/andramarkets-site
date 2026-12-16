-- Andra Markets, Your mind (research/): what a reader keeps in the Research Library's galaxy.
-- A reader saves documents of the library and writes notes of their own; each is a star of
-- their galaxy, and links join them. Written from the browser (assets/universe.js) with the
-- reader's own session. Owner, 15 Dec 2026: it will be a paid feature, so for now nobody sees
-- it: only the accounts listed in mind_members get in, and they are added by hand from the
-- SQL editor:
--   insert into public.mind_members (user_id) select id from auth.users where email = '...';
-- NOT APPLIED YET. Safe to run again.
--
-- Row-level security: a reader reads and changes only their own rows, and only while they are
-- a member; nobody else, the publishable key included, can read them. Deleting the account
-- deletes the rows (on delete cascade).

create table if not exists public.mind_members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.mind_members enable row level security;   -- no policy: no reader sees or changes it
revoke all on public.mind_members from anon, authenticated;

create or replace function public.mind_access() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.mind_members m where m.user_id = (select auth.uid())); $$;
revoke all on function public.mind_access() from public;
grant execute on function public.mind_access() to anon, authenticated;

-- A star of a reader's mind: a document of the library ('doc', its key in doc) or a note
-- of their own ('note', title and body).
create table if not exists public.mind_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null check (kind in ('doc', 'note')),
  doc text check (char_length(doc) <= 300),
  title text not null default '' check (char_length(title) <= 160),
  body text not null default '' check (char_length(body) <= 20000),
  check ((kind = 'doc') = (doc is not null))
);
create unique index if not exists mind_items_doc on public.mind_items (user_id, doc) where kind = 'doc';
create index if not exists mind_items_user on public.mind_items (user_id, created_at);

-- A link between two stars of the same reader, kept once whichever way it was drawn.
create table if not exists public.mind_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  a uuid not null references public.mind_items (id) on delete cascade,
  b uuid not null references public.mind_items (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (a < b),
  unique (user_id, a, b)
);
create index if not exists mind_links_b on public.mind_links (b);

alter table public.mind_items enable row level security;
alter table public.mind_links enable row level security;

drop policy if exists "own mind: items" on public.mind_items;
create policy "own mind: items" on public.mind_items for all to authenticated
  using ((select auth.uid()) = user_id and (select public.mind_access()))
  with check ((select auth.uid()) = user_id and (select public.mind_access()));

-- a link joins two of the reader's own stars, never somebody else's
drop policy if exists "own mind: links" on public.mind_links;
create policy "own mind: links" on public.mind_links for all to authenticated
  using ((select auth.uid()) = user_id and (select public.mind_access()))
  with check ((select auth.uid()) = user_id and (select public.mind_access())
    and exists (select 1 from public.mind_items i where i.id = a and i.user_id = (select auth.uid()))
    and exists (select 1 from public.mind_items i where i.id = b and i.user_id = (select auth.uid())));

revoke all on public.mind_items, public.mind_links from anon;
grant select, insert, update, delete on public.mind_items to authenticated;
grant select, insert, delete on public.mind_links to authenticated;

-- updated_at follows every change; id, user_id and created_at never change
create or replace function public.mind_items_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.id := old.id; new.user_id := old.user_id; new.created_at := old.created_at; new.kind := old.kind; new.doc := old.doc;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists mind_items_touch on public.mind_items;
create trigger mind_items_touch before update on public.mind_items
  for each row execute function public.mind_items_touch();

-- At most 1,000 stars and 4,000 links a reader.
create or replace function public.mind_cap() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'mind_items' then
    if (select count(*) from public.mind_items where user_id = new.user_id) >= 1000 then
      raise exception 'mind full' using errcode = 'check_violation';
    end if;
  elsif (select count(*) from public.mind_links where user_id = new.user_id) >= 4000 then
    raise exception 'mind full' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.mind_cap() from public, anon, authenticated;
drop trigger if exists mind_items_cap on public.mind_items;
create trigger mind_items_cap before insert on public.mind_items
  for each row execute function public.mind_cap();
drop trigger if exists mind_links_cap on public.mind_links;
create trigger mind_links_cap before insert on public.mind_links
  for each row execute function public.mind_cap();
