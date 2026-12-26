-- Andra Markets forum (forum/; owner-approved mock, 6 Dec 2026: docs/proposals/forum.html, third pass).
-- One chat room for everyone, like a group chat: text messages, replies that quote a message, one emoji
-- reaction per reader on each message, links to the site's own pages, charts made in the chart maker (owner,
-- 6 Dec 2026: docs/proposals/forum-chart-maker.html; kept as a recipe, never a picture), reports, and administrators who can
-- delete any message and shut a reader out. Paste in the Supabase SQL Editor after docs/leagues.sql (the
-- forum uses the leagues' public names, league_players, and their administrators, league_admins) and docs/interviews.sql
-- (a card may show the best mock interview), and run it
-- once; it can be run again. Every table has row level security on and no policy: the page reaches them only
-- through the functions below, which check who is asking (auth.uid()).

create table if not exists public.forum_messages (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 1000),
  reply_to bigint references public.forum_messages(id) on delete set null,
  link text check (link is null or (link ~ '^[a-z0-9][a-z0-9/._-]{0,118}/$' and link !~ '\.\.')),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
-- A chart from the chart maker: the market, the dates, the indicators and every stroke, which each reader's
-- browser draws again from the site's own prices. Only forum_chart() below writes it.
alter table public.forum_messages add column if not exists chart jsonb check (chart is null or octet_length(chart::text) <= 24000);
-- a message says something, links a page or carries a chart, until it is deleted
alter table public.forum_messages drop constraint if exists forum_messages_said;
alter table public.forum_messages add constraint forum_messages_said check (body <> '' or link is not null or chart is not null or deleted_at is not null);
create index if not exists forum_messages_user_at on public.forum_messages (user_id, created_at desc);

create table if not exists public.forum_reactions (
  message_id bigint not null references public.forum_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '😮', '🔥', '📈', '📉')),
  primary key (message_id, user_id)
);

create table if not exists public.forum_reports (
  message_id bigint not null references public.forum_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (message_id, user_id)
);

create table if not exists public.forum_shut (
  user_id uuid primary key references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);

-- Who has the room open: the page says so every few seconds while it is open.
create table if not exists public.forum_seen (
  user_id uuid primary key references auth.users(id) on delete cascade,
  at timestamptz not null default now()
);

-- One number that goes up with every change in the room, so a page that asks "anything new?" gets a
-- short answer when nothing has changed.
create table if not exists public.forum_rev (id int primary key default 1 check (id = 1), rev bigint not null default 0);
insert into public.forum_rev (id, rev) values (1, 0) on conflict do nothing;

alter table public.forum_messages enable row level security;
alter table public.forum_reactions enable row level security;
alter table public.forum_reports enable row level security;
alter table public.forum_shut enable row level security;
alter table public.forum_seen enable row level security;
alter table public.forum_rev enable row level security;
revoke all on public.forum_messages, public.forum_reactions, public.forum_reports, public.forum_shut,
  public.forum_seen, public.forum_rev from anon, authenticated;

create or replace function public.forum_bump() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.forum_rev set rev = rev + 1 where id = 1;
  return null;
end $$;
drop trigger if exists forum_messages_bump on public.forum_messages;
create trigger forum_messages_bump after insert or update or delete on public.forum_messages for each statement execute function public.forum_bump();
drop trigger if exists forum_reactions_bump on public.forum_reactions;
create trigger forum_reactions_bump after insert or update or delete on public.forum_reactions for each statement execute function public.forum_bump();
drop trigger if exists forum_shut_bump on public.forum_shut;
create trigger forum_shut_bump after insert or update or delete on public.forum_shut for each statement execute function public.forum_bump();

-- Profiles (owner, 9 Dec 2026: docs/proposals/account-profile.html): a photo, a description and a link to
-- LinkedIn, shown beside a reader's messages and on their card. The photo itself is a file of the public
-- Storage bucket "avatars", named after the reader (<their id>.jpg, which only they may write); photo is the
-- moment it was last changed, so a new photo has a new address, or null when there is none.
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  bio text not null default '' check (char_length(bio) <= 500),
  linkedin text check (linkedin is null or linkedin ~ '^https://www\.linkedin\.com/in/[A-Za-z0-9%_-]{3,100}$'),
  photo bigint,
  updated_at timestamptz not null default now()
);
-- Settings (owner, 9 Dec 2026: docs/proposals/account-settings.html): more to say on the card (a headline, where
-- the reader studies or works, their city, the division they aim for and where they are on the way), and what
-- the reader lets others see.
alter table public.profiles add column if not exists headline text not null default '' check (char_length(headline) <= 80);
alter table public.profiles add column if not exists org text not null default '' check (char_length(org) <= 60);
alter table public.profiles add column if not exists city text not null default '' check (char_length(city) <= 60);
alter table public.profiles add column if not exists aim smallint not null default 0 check (aim between 0 and 5);      -- 0 not said, 1 IB, 2 S&T, 3 AM and research, 4 Quant, 5 Hedge funds
alter table public.profiles add column if not exists stage smallint not null default 0 check (stage between 0 and 5);  -- 0 not said, 1 student, 2 intern, 3 analyst or associate, 4 changing career, 5 here for the markets
alter table public.profiles add column if not exists signed_only boolean not null default false;   -- the card only for signed-in readers
alter table public.profiles add column if not exists here boolean not null default true;            -- named in "Here now"
alter table public.profiles add column if not exists show_league boolean not null default true;     -- the link to the League record on the card
alter table public.profiles add column if not exists show_division boolean not null default false;  -- the division test's result on the card
alter table public.profiles add column if not exists show_interview boolean not null default false; -- the best mock interview on the card
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
drop trigger if exists profiles_bump on public.profiles;
create trigger profiles_bump after insert or update or delete on public.profiles for each statement execute function public.forum_bump();

-- The photos: 256px squares made in the reader's browser, 150 KB at most, JPEG only.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 153600, array['image/jpeg'])
  on conflict (id) do update set public = true, file_size_limit = 153600, allowed_mime_types = array['image/jpeg'];
drop policy if exists "avatars: read your own" on storage.objects;
create policy "avatars: read your own" on storage.objects for select to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');
drop policy if exists "avatars: add your own" on storage.objects;
create policy "avatars: add your own" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');
drop policy if exists "avatars: change your own" on storage.objects;
create policy "avatars: change your own" on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg')
  with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');
drop policy if exists "avatars: remove your own" on storage.objects;
create policy "avatars: remove your own" on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and name = (select auth.uid())::text || '.jpg');

-- Where a reader's photo is, inside the bucket, or null: "<id>.jpg?v=<when it was changed>".
create or replace function public.forum_photo(who uuid) returns text
language sql stable security definer set search_path = '' as $$
  select who::text || '.jpg?v=' || f.photo from public.profiles f where f.user_id = who and f.photo is not null
$$;

-- A message as the page draws it.
create or replace function public.forum_json(m public.forum_messages, me uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', m.id,
    'at', m.created_at,
    'h', coalesce(p.handle, 'someone'),
    'd', p.division,
    'p', public.forum_photo(m.user_id),
    'staff', exists (select 1 from public.league_admins a where a.user_id = m.user_id),
    'own', m.user_id = me,
    'x', m.deleted_at is not null,
    't', case when m.deleted_at is null then m.body else '' end,
    'l', case when m.deleted_at is null then m.link end,
    'c', case when m.deleted_at is null then m.chart end,
    're', m.reply_to,
    'rq', (select jsonb_build_object('h', coalesce(qp.handle, 'someone'), 't', case when q.deleted_at is null then left(q.body, 160) else '' end,
                                     'c', q.deleted_at is null and q.chart is not null, 'x', q.deleted_at is not null, 'own', q.user_id = me)
           from public.forum_messages q left join public.league_players qp on qp.user_id = q.user_id where q.id = m.reply_to),
    'rx', coalesce((select jsonb_object_agg(e, n) from (select r.emoji e, count(*) n from public.forum_reactions r where r.message_id = m.id group by r.emoji) s), '{}'::jsonb),
    'mine', (select r.emoji from public.forum_reactions r where r.message_id = m.id and r.user_id = me))
  from (select 1) one left join public.league_players p on p.user_id = m.user_id
$$;

-- What the page asks for every few seconds. rev: the number the page last saw (0 the first time);
-- before: an id, to read further back. Answers {rev, same} when nothing has changed, else the newest
-- 80 messages (or the 80 before "before"), who is here, and who the reader is.
create or replace function public.forum_feed(rev bigint default 0, before bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); cur bigint; msgs jsonb; here jsonb; me jsonb;
begin
  if uid is not null then
    insert into public.forum_seen (user_id, at) values (uid, now()) on conflict (user_id) do update set at = excluded.at;
  end if;
  select r.rev into cur from public.forum_rev r where r.id = 1;
  select coalesce(jsonb_agg(jsonb_build_object('h', p.handle, 'd', p.division, 'p', public.forum_photo(p.user_id)) order by s.at desc), '[]'::jsonb) into here
    from public.forum_seen s join public.league_players p on p.user_id = s.user_id
    where s.at > now() - interval '45 seconds' and not exists (select 1 from public.forum_shut f where f.user_id = s.user_id)
      and not exists (select 1 from public.profiles f where f.user_id = s.user_id and not f.here);
  -- 0 is the page's first ask: it always gets the room, even before the first message (the counter is still 0)
  if before is null and forum_feed.rev = cur and forum_feed.rev > 0 then
    return jsonb_build_object('rev', cur, 'same', true, 'here', here);
  end if;
  select coalesce(jsonb_agg(public.forum_json(m, uid) order by m.id), '[]'::jsonb) into msgs
    from (select * from public.forum_messages x where before is null or x.id < before order by x.id desc limit 80) m;
  if uid is not null then
    select jsonb_build_object('handle', p.handle, 'd', p.division, 'p', public.forum_photo(uid),
             'admin', exists (select 1 from public.league_admins a where a.user_id = uid),
             'shut', exists (select 1 from public.forum_shut f where f.user_id = uid))
      into me from (select 1) one left join public.league_players p on p.user_id = uid;
  end if;
  return jsonb_build_object('rev', cur, 'msgs', msgs, 'here', here, 'me', me,
                            'members', (select count(*) from public.league_players where not bot and user_id is not null),
                            'more', (select count(*) > 80 from (select 1 from public.forum_messages x where before is null or x.id < before limit 81) c));
end $$;

-- A chart as the chart maker sends it, rebuilt from the fields it may have, or null if any is wrong:
-- {v:1, k: "m:sp500" (a market of the terminal) or "c:AAPL" (a company), f and t: the first and last day shown,
-- y: "c" candles or "l" line, i: indicators on the price, s: up to two below it, d: up to 80 drawings, each
-- {t: pen, line, hline, arrow, rect or text, c: one of the five pen colours (0 to 4), p: its points as
-- [bars from the first day, price], s: a text's words}.
create or replace function public.forum_chart(c jsonb) returns jsonb
language plpgsql immutable set search_path = '' as $$
declare d jsonb; out_d jsonb := '[]'::jsonb; one jsonb; n int;
begin
  if c is null or jsonb_typeof(c) <> 'object' or octet_length(c::text) > 24000 then return null; end if;
  -- a chart of a close note (owner, 6 Dec 2026): the note's date and which of its charts; the page draws it
  if c ? 'g' then
    if coalesce(c->>'r', '') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(c->>'g', '') not in ('takeaways', 'desk_view', 'equities',
       'rates', 'credit', 'fx', 'commodities', 'volatility', 'digital', 'international') then return null; end if;
    return jsonb_build_object('r', c->>'r', 'g', c->>'g');
  end if;
  if coalesce(c->>'k', '') !~ '^(m:[a-z0-9]{2,12}|c:[A-Z0-9][A-Z0-9.^=-]{0,14})$' then return null; end if;
  if coalesce(c->>'f', '') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(c->>'t', '') !~ '^\d{4}-\d{2}-\d{2}$' or c->>'f' > c->>'t' then return null; end if;
  if coalesce(c->>'y', '') not in ('c', 'l') then return null; end if;
  if jsonb_typeof(coalesce(c->'i', '[]')) <> 'array' or jsonb_typeof(coalesce(c->'s', '[]')) <> 'array' or jsonb_typeof(coalesce(c->'d', '[]')) <> 'array' then return null; end if;
  if exists (select 1 from jsonb_array_elements(coalesce(c->'i', '[]')) x where x not in ('"sma20"', '"sma50"', '"sma200"', '"ema21"', '"boll"'))
     or jsonb_array_length(coalesce(c->'s', '[]')) > 2
     or exists (select 1 from jsonb_array_elements(coalesce(c->'s', '[]')) x where x not in ('"vol"', '"rsi"', '"macd"'))
     or jsonb_array_length(coalesce(c->'d', '[]')) > 80 then return null; end if;
  for d in select x from jsonb_array_elements(coalesce(c->'d', '[]')) x loop
    if jsonb_typeof(d) <> 'object' or coalesce(d->>'t', '') not in ('pen', 'line', 'hline', 'arrow', 'rect', 'text')
       or jsonb_typeof(d->'c') <> 'number' or (d->>'c') !~ '^[0-4]$' or jsonb_typeof(d->'p') <> 'array' then return null; end if;
    n := jsonb_array_length(d->'p');
    if n < 1 or n > 600 or (d->>'t' in ('line', 'arrow', 'rect') and n <> 2) or (d->>'t' in ('hline', 'text') and n <> 1)
       or jsonb_path_exists(d->'p', 'strict $[*] ? (@.type() != "array" || @.size() != 2)')
       or jsonb_path_exists(d->'p', 'strict $[*][*] ? (@.type() != "number")') then return null; end if;
    one := jsonb_build_object('t', d->'t', 'c', d->'c', 'p', d->'p');
    if d->>'t' = 'text' then
      if jsonb_typeof(d->'s') <> 'string' or btrim(d->>'s') = '' or char_length(d->>'s') > 60 then return null; end if;
      one := one || jsonb_build_object('s', btrim(d->>'s'));
    end if;
    out_d := out_d || jsonb_build_array(one);
  end loop;
  return jsonb_build_object('v', 1, 'k', c->'k', 'f', c->'f', 't', c->'t', 'y', c->'y',
                            'i', coalesce(c->'i', '[]'), 's', coalesce(c->'s', '[]'), 'd', out_d);
end $$;

-- Send a message. body: up to 1,000 characters; reply: the id of the message it answers; link: the path of a
-- page of the site ("fed-rates/"); chart: a chart from the chart maker (forum_chart above).
-- Errors: signin, handle (no public name yet), shut, empty, long, link, chart, slow.
drop function if exists public.forum_post(text, bigint, text);
create or replace function public.forum_post(body text, reply bigint default null, link text default null, chart jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); b text := btrim(coalesce(body, '')); l text := nullif(btrim(coalesce(link, '')), '');
        c jsonb := public.forum_chart(chart); new_id bigint;
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  if not exists (select 1 from public.league_players p where p.user_id = uid) then return jsonb_build_object('error', 'handle'); end if;
  if exists (select 1 from public.forum_shut f where f.user_id = uid) then return jsonb_build_object('error', 'shut'); end if;
  if chart is not null and jsonb_typeof(chart) <> 'null' and c is null then return jsonb_build_object('error', 'chart'); end if;
  if b = '' and l is null and c is null then return jsonb_build_object('error', 'empty'); end if;
  if char_length(b) > 1000 then return jsonb_build_object('error', 'long'); end if;
  if l is not null and (l !~ '^[a-z0-9][a-z0-9/._-]{0,118}/$' or l ~ '\.\.') then return jsonb_build_object('error', 'link'); end if;
  if (select count(*) from public.forum_messages m where m.user_id = uid and m.created_at > now() - interval '1 minute') >= 12 then
    return jsonb_build_object('error', 'slow');
  end if;
  if reply is not null and not exists (select 1 from public.forum_messages m where m.id = reply) then reply := null; end if;
  insert into public.forum_messages (user_id, body, reply_to, link, chart) values (uid, b, reply, l, c) returning id into new_id;
  return jsonb_build_object('ok', true, 'id', new_id);
end $$;

-- React to a message: the same emoji again takes it away; another replaces it (one reaction a reader).
create or replace function public.forum_react(id bigint, emoji text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); was text;
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  if exists (select 1 from public.forum_shut f where f.user_id = uid) then return jsonb_build_object('error', 'shut'); end if;
  if emoji not in ('👍', '❤️', '😂', '😮', '🔥', '📈', '📉') then return jsonb_build_object('error', 'emoji'); end if;
  if not exists (select 1 from public.forum_messages m where m.id = forum_react.id and m.deleted_at is null) then return jsonb_build_object('error', 'none'); end if;
  select r.emoji into was from public.forum_reactions r where r.message_id = forum_react.id and r.user_id = uid;
  if was = emoji then
    delete from public.forum_reactions r where r.message_id = forum_react.id and r.user_id = uid;
  else
    insert into public.forum_reactions (message_id, user_id, emoji) values (forum_react.id, uid, emoji)
      on conflict (message_id, user_id) do update set emoji = excluded.emoji;
  end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.forum_report(id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  insert into public.forum_reports (message_id, user_id) select m.id, uid from public.forum_messages m where m.id = forum_report.id
    on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- Delete a message for everyone: its writer or an administrator. The message leaves "This message was deleted".
create or replace function public.forum_delete(id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  update public.forum_messages m set deleted_at = now(), body = '', link = null, chart = null
    where m.id = forum_delete.id and m.deleted_at is null
      and (m.user_id = uid or exists (select 1 from public.league_admins a where a.user_id = uid));
  if not found then return jsonb_build_object('error', 'none'); end if;
  delete from public.forum_reactions r where r.message_id = forum_delete.id;
  return jsonb_build_object('ok', true);
end $$;

-- Shut a reader out of the forum, or let them back (administrators only). They can still read.
create or replace function public.forum_shut_out(h text, shut boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if not exists (select 1 from public.league_admins a where a.user_id = auth.uid()) then return jsonb_build_object('error', 'admin'); end if;
  select p.user_id into who from public.league_players p where p.handle_key = lower(btrim(h)) and not p.bot;
  if who is null then return jsonb_build_object('error', 'none'); end if;
  if shut then insert into public.forum_shut (user_id) values (who) on conflict do nothing;
  else delete from public.forum_shut f where f.user_id = who; end if;
  return jsonb_build_object('ok', true);
end $$;

-- The division test's result as the account keeps it (assets/division-test.js): {name, pct}, or null.
create or replace function public.profile_division(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', left(u.raw_user_meta_data #>> '{division_test,name}', 60), 'pct', (u.raw_user_meta_data #>> '{division_test,pct}'))
  from auth.users u where u.id = who and jsonb_typeof(u.raw_user_meta_data #> '{division_test,name}') = 'string'
$$;
-- The best mock interview: {score: 0 to 100, track}, or null.
create or replace function public.profile_interview(who uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('score', r.score, 'track', r.track) from public.interview_reports r where r.user_id = who order by r.score desc, r.created_at desc limit 1
$$;

-- A reader's card: their public name, photo, headline, place, description, LinkedIn, division, when they joined
-- and how much they have said, and what they chose to show (Settings, Privacy). A card kept for signed-in
-- readers answers the others with the name, photo and division only, and 'hidden'.
create or replace function public.forum_person(h text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when coalesce(f.signed_only, false) and auth.uid() is null then
    jsonb_build_object('h', p.handle, 'd', p.division, 'since', p.created_at::date, 'p', public.forum_photo(p.user_id), 'hidden', true,
      'staff', exists (select 1 from public.league_admins a where a.user_id = p.user_id))
  else jsonb_build_object('h', p.handle, 'd', p.division, 'since', p.created_at::date,
    'p', public.forum_photo(p.user_id), 'bio', f.bio, 'ln', f.linkedin,
    'hl', f.headline, 'org', f.org, 'city', f.city, 'aim', f.aim, 'stage', f.stage,
    'league', coalesce(f.show_league, true),
    'dv', case when f.show_division then public.profile_division(p.user_id) end,
    'iv', case when f.show_interview then public.profile_interview(p.user_id) end,
    'msgs', (select count(*) from public.forum_messages m where m.user_id = p.user_id and m.deleted_at is null),
    'rx', (select count(*) from public.forum_reactions r join public.forum_messages m on m.id = r.message_id where m.user_id = p.user_id),
    'staff', exists (select 1 from public.league_admins a where a.user_id = p.user_id),
    'shut', exists (select 1 from public.forum_shut f2 where f2.user_id = p.user_id)) end
  from public.league_players p left join public.profiles f on f.user_id = p.user_id
  where p.handle_key = lower(btrim(h)) and not p.bot
$$;

-- The reader's own profile and settings, for account/. file is the name their photo must be sent to the bucket
-- under; dv and iv are what Privacy would show; n counts what Your data holds.
create or replace function public.profile_mine() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('handle', p.handle, 'd', p.division, 'since', p.created_at::date, 'bio', coalesce(f.bio, ''), 'ln', f.linkedin,
    'p', public.forum_photo(auth.uid()), 'file', auth.uid()::text || '.jpg',
    'hl', coalesce(f.headline, ''), 'org', coalesce(f.org, ''), 'city', coalesce(f.city, ''), 'aim', coalesce(f.aim, 0), 'stage', coalesce(f.stage, 0),
    'signed', coalesce(f.signed_only, false), 'here', coalesce(f.here, true), 'league', coalesce(f.show_league, true),
    'division', coalesce(f.show_division, false), 'interview', coalesce(f.show_interview, false),
    'dv', public.profile_division(auth.uid()), 'iv', public.profile_interview(auth.uid()),
    'n', jsonb_build_object(
      'msgs', (select count(*) from public.forum_messages m where m.user_id = auth.uid() and m.deleted_at is null),
      'rx', (select count(*) from public.forum_reactions r where r.user_id = auth.uid()),
      'sessions', (select count(*) from public.league_results r where r.player_id = p.id),
      'interviews', (select count(*) from public.interview_reports r where r.user_id = auth.uid()),
      'monitor', (select count(*) from public.monitor_books b where b.user_id = auth.uid()) + (select count(*) from public.monitor_links l where l.user_id = auth.uid())))
  from (select 1) one left join public.league_players p on p.user_id = auth.uid()
    left join public.profiles f on f.user_id = auth.uid()
  where auth.uid() is not null
$$;

-- Save it: only the keys that are sent change. bio: up to 500 characters of plain text. linkedin: a
-- linkedin.com/in/ address, however it was typed (with or without https, www or a country), kept in one form;
-- '' removes it. photo: true after sending a new photo to the bucket, false to show none. headline (80), org and
-- city (60): one line each. aim and stage: 0 to 5. signed, here, league, division, interview: the Privacy words.
drop function if exists public.profile_save(text, text, boolean);
create or replace function public.profile_save(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); f public.profiles; l text; slug text; k text;
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  if p is null or jsonb_typeof(p) <> 'object' then return jsonb_build_object('error', 'shape'); end if;
  if exists (select 1 from public.forum_shut s where s.user_id = uid) then return jsonb_build_object('error', 'shut'); end if;
  select * into f from public.profiles x where x.user_id = uid;
  if f.user_id is null then
    f.user_id := uid; f.bio := ''; f.headline := ''; f.org := ''; f.city := ''; f.aim := 0; f.stage := 0;
    f.signed_only := false; f.here := true; f.show_league := true; f.show_division := false; f.show_interview := false;
  end if;
  if p ? 'bio' then
    f.bio := btrim(regexp_replace(coalesce(p ->> 'bio', ''), E'\\n{3,}', E'\n\n', 'g'));
    if char_length(f.bio) > 500 then return jsonb_build_object('error', 'long'); end if;
  end if;
  -- one line each: any run of spaces or line breaks is one space
  if p ? 'headline' then f.headline := btrim(regexp_replace(coalesce(p ->> 'headline', ''), '\s+', ' ', 'g')); end if;
  if p ? 'org' then f.org := btrim(regexp_replace(coalesce(p ->> 'org', ''), '\s+', ' ', 'g')); end if;
  if p ? 'city' then f.city := btrim(regexp_replace(coalesce(p ->> 'city', ''), '\s+', ' ', 'g')); end if;
  if char_length(f.headline) > 80 or char_length(f.org) > 60 or char_length(f.city) > 60 then return jsonb_build_object('error', 'long'); end if;
  foreach k in array array['aim', 'stage'] loop
    if p ? k and (p ->> k) !~ '^[0-5]$' then return jsonb_build_object('error', 'shape'); end if;
  end loop;
  if p ? 'aim' then f.aim := (p ->> 'aim')::smallint; end if;
  if p ? 'stage' then f.stage := (p ->> 'stage')::smallint; end if;
  foreach k in array array['signed', 'here', 'league', 'division', 'interview'] loop
    if p ? k and jsonb_typeof(p -> k) <> 'boolean' then return jsonb_build_object('error', 'shape'); end if;
  end loop;
  if p ? 'signed' then f.signed_only := (p -> 'signed')::boolean; end if;
  if p ? 'here' then f.here := (p -> 'here')::boolean; end if;
  if p ? 'league' then f.show_league := (p -> 'league')::boolean; end if;
  if p ? 'division' then f.show_division := (p -> 'division')::boolean; end if;
  if p ? 'interview' then f.show_interview := (p -> 'interview')::boolean; end if;
  if p ? 'linkedin' then
    l := btrim(coalesce(p ->> 'linkedin', ''));
    if l = '' then f.linkedin := null;
    else
      slug := substring(l from '^(?:https?://)?(?:[a-z]{2,3}\.)?linkedin\.com/in/([A-Za-z0-9%_-]{3,100})/?(?:\?.*)?$');
      if slug is null then return jsonb_build_object('error', 'linkedin'); end if;
      f.linkedin := 'https://www.linkedin.com/in/' || slug;
    end if;
  end if;
  if p ? 'photo' then
    if jsonb_typeof(p -> 'photo') <> 'boolean' then return jsonb_build_object('error', 'shape'); end if;
    if (p -> 'photo')::boolean then
      if not exists (select 1 from storage.objects o where o.bucket_id = 'avatars' and o.name = uid::text || '.jpg') then
        return jsonb_build_object('error', 'photo');
      end if;
      f.photo := floor(extract(epoch from now()))::bigint;
    else f.photo := null;
    end if;
  end if;
  insert into public.profiles as t (user_id, bio, linkedin, photo, headline, org, city, aim, stage, signed_only, here, show_league, show_division, show_interview, updated_at)
    values (uid, f.bio, f.linkedin, f.photo, f.headline, f.org, f.city, f.aim, f.stage, f.signed_only, f.here, f.show_league, f.show_division, f.show_interview, now())
    on conflict (user_id) do update set bio = excluded.bio, linkedin = excluded.linkedin, photo = excluded.photo, headline = excluded.headline,
      org = excluded.org, city = excluded.city, aim = excluded.aim, stage = excluded.stage, signed_only = excluded.signed_only, here = excluded.here,
      show_league = excluded.show_league, show_division = excluded.show_division, show_interview = excluded.show_interview, updated_at = now();
  return jsonb_build_object('ok', true) || public.profile_mine();
end $$;

-- Your data (Settings): everything kept with the reader's account, as one document the page saves as a file.
create or replace function public.profile_export() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'made', now(), 'site', 'Andra Markets',
    'account', (select jsonb_build_object('email', u.email, 'created', u.created_at, 'last_sign_in', u.last_sign_in_at, 'division_test', u.raw_user_meta_data -> 'division_test')
                from auth.users u where u.id = auth.uid()),
    'profile', (select to_jsonb(f) - 'user_id' || jsonb_build_object('photo', public.forum_photo(auth.uid())) from public.profiles f where f.user_id = auth.uid()),
    'leagues', (select jsonb_build_object('public_name', p.handle, 'division', p.division, 'since', p.created_at,
                  'sessions', (select coalesce(jsonb_agg(jsonb_build_object('day', r.day, 'points', r.points, 'return', r.ret, 'fills', r.fills, 'at', r.at) order by r.day), '[]'::jsonb)
                               from public.league_results r where r.player_id = p.id),
                  'weeks', (select coalesce(jsonb_agg(to_jsonb(h) - 'player_id' - 'grp' order by h.week), '[]'::jsonb) from public.league_history h where h.player_id = p.id),
                  'private_leagues', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'joined', m.joined_at, 'yours', l.owner = p.id) order by m.joined_at), '[]'::jsonb)
                               from public.league_members m join public.leagues l on l.id = m.league_id where m.player_id = p.id),
                  'fills', (select coalesce(jsonb_agg(to_jsonb(x) - 'player_id' order by x.day, x.seq), '[]'::jsonb) from public.league_fills x where x.player_id = p.id))
                from public.league_players p where p.user_id = auth.uid()),
    'forum', jsonb_build_object(
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'at', m.created_at, 'text', m.body, 'link', m.link, 'chart', m.chart, 'reply_to', m.reply_to,
                     'deleted', m.deleted_at) order by m.id), '[]'::jsonb) from public.forum_messages m where m.user_id = auth.uid()),
      'reactions', (select coalesce(jsonb_agg(jsonb_build_object('message', r.message_id, 'emoji', r.emoji)), '[]'::jsonb) from public.forum_reactions r where r.user_id = auth.uid()),
      'last_seen', (select s.at from public.forum_seen s where s.user_id = auth.uid()),
      'reports_sent', (select count(*) from public.forum_reports r where r.user_id = auth.uid())),
    'interviews', (select coalesce(jsonb_agg(to_jsonb(r) - 'user_id' order by r.created_at), '[]'::jsonb) from public.interview_reports r where r.user_id = auth.uid()),
    -- The Market Map (docs/market-map.sql, to run before this file): the places the reader follows.
    'market_map', (select coalesce(jsonb_agg(jsonb_build_object('place', w.name, 'lon', w.lon, 'lat', w.lat, 'since', w.created_at) order by w.created_at), '[]'::jsonb) from public.map_follows w where w.user_id = auth.uid()),
    -- The Portfolio monitor (docs/monitor.sql, to run before this file): everything but the broker's token, which must never leave the vault.
    'portfolio_monitor', jsonb_build_object(
      'brokers', (select coalesce(jsonb_agg(jsonb_build_object('broker', b.broker, 'kind', b.kind, 'added', b.added_at, 'changed', b.changed_at, 'holdings', b.book) order by b.added_at), '[]'::jsonb)
                  from public.monitor_books b where b.user_id = auth.uid()),
      'connection', (select jsonb_build_object('broker', l.broker, 'query_id', l.query_id, 'connected', l.connected_at, 'last_report', l.read_at, 'holdings', l.snapshot,
                       'token', 'kept encrypted and left out of this file')
                     from public.monitor_links l where l.user_id = auth.uid())))
  where auth.uid() is not null
$$;

-- Take a reader's photo, headline, place, description and link off the forum (administrators only). The file stays in the
-- bucket, unshown, until its owner replaces or removes it.
create or replace function public.profile_clear(h text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who uuid;
begin
  if not exists (select 1 from public.league_admins a where a.user_id = auth.uid()) then return jsonb_build_object('error', 'admin'); end if;
  select p.user_id into who from public.league_players p where p.handle_key = lower(btrim(h)) and not p.bot;
  if who is null then return jsonb_build_object('error', 'none'); end if;
  update public.profiles f set bio = '', linkedin = null, photo = null, headline = '', org = '', city = '', updated_at = now() where f.user_id = who;
  return jsonb_build_object('ok', true);
end $$;

-- What has been reported and not deleted, newest first (administrators only).
create or replace function public.forum_reported() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(x order by (x->>'last') desc), '[]'::jsonb) from (
    select public.forum_json(m, auth.uid()) || jsonb_build_object('reports', count(r.*), 'last', max(r.at)) x
    from public.forum_reports r join public.forum_messages m on m.id = r.message_id
    where m.deleted_at is null and exists (select 1 from public.league_admins a where a.user_id = auth.uid())
    group by m.id) s
$$;

revoke execute on function public.forum_bump(), public.forum_json(public.forum_messages, uuid), public.forum_chart(jsonb), public.forum_photo(uuid),
  public.profile_division(uuid), public.profile_interview(uuid) from public, anon, authenticated;
grant execute on function public.profile_mine(), public.profile_save(jsonb), public.profile_clear(text), public.profile_export() to authenticated;
revoke execute on function public.profile_mine(), public.profile_save(jsonb), public.profile_clear(text), public.profile_export() from public, anon;
grant execute on function public.forum_feed(bigint, bigint), public.forum_person(text) to anon, authenticated;
grant execute on function public.forum_post(text, bigint, text, jsonb), public.forum_react(bigint, text), public.forum_report(bigint),
  public.forum_delete(bigint), public.forum_shut_out(text, boolean), public.forum_reported() to authenticated;
revoke execute on function public.forum_post(text, bigint, text, jsonb), public.forum_react(bigint, text), public.forum_report(bigint),
  public.forum_delete(bigint), public.forum_shut_out(text, boolean), public.forum_reported() from public, anon;
