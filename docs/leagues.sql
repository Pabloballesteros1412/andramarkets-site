-- Andra Markets leagues (leagues/): the tables and functions behind them, in the
-- project's Supabase database (README, Leagues). Applied on 2 Dec 2026; kept here so
-- the database can be rebuilt. Safe to run again.
--
-- A league day is a weekday in New York. Each day one hidden session is drawn (the
-- Edge Function "league" draws it, checks a player's fills against the session's real
-- bars and writes the score). A week is Monday to Friday and counts a player's best
-- four sessions. Players sit in groups of 30 inside one of five divisions (1 is the
-- top); when a new week opens, the first five of each group go up and the last five
-- go down. Groups are filled with bots (not marked in the tables since 11 Dec 2026; How it works says they exist) so a
-- table is never empty; a bot leaves when a person takes its seat.
--
-- Nothing here can be read or written from the browser except through the functions
-- granted at the foot: every table has row level security on and no policy.

create table if not exists public.league_players (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete cascade,
  handle text not null,
  handle_key text not null unique,
  division smallint not null default 5 check (division between 1 and 5),
  bot boolean not null default false,
  skill real not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.league_weeks (week date primary key, opened_at timestamptz not null default now());
create table if not exists public.league_days (day date primary key, session_day date not null, bars smallint not null);
create table if not exists public.league_starts (
  player_id uuid not null references public.league_players(id) on delete cascade,
  day date not null, started_at timestamptz not null default now(), primary key (player_id, day));
create table if not exists public.league_results (
  player_id uuid not null references public.league_players(id) on delete cascade,
  day date not null, points numeric(7,2) not null, ret numeric(7,2), fills smallint not null default 0,
  at timestamptz not null default now(), primary key (player_id, day));
create index if not exists league_results_day on public.league_results (day);
create table if not exists public.league_groups (
  week date not null, player_id uuid not null references public.league_players(id) on delete cascade,
  division smallint not null, grp int not null, primary key (week, player_id));
create index if not exists league_groups_seat on public.league_groups (week, division, grp);
create table if not exists public.league_history (
  week date not null, player_id uuid not null references public.league_players(id) on delete cascade,
  division smallint not null, grp int not null, place smallint not null, of smallint not null,
  points numeric(7,2) not null, played smallint not null, moved smallint not null, primary key (week, player_id));
create table if not exists public.leagues (
  id uuid primary key default gen_random_uuid(), name text not null, code text not null unique,
  owner uuid not null references public.league_players(id) on delete cascade, created_at timestamptz not null default now());
create table if not exists public.league_members (
  league_id uuid not null references public.leagues(id) on delete cascade,
  player_id uuid not null references public.league_players(id) on delete cascade,
  joined_at timestamptz not null default now(), primary key (league_id, player_id));
create index if not exists league_members_player on public.league_members (player_id);

alter table public.league_players enable row level security;
alter table public.league_weeks enable row level security;
alter table public.league_days enable row level security;
alter table public.league_starts enable row level security;
alter table public.league_results enable row level security;
alter table public.league_groups enable row level security;
alter table public.league_history enable row level security;
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
revoke all on public.league_players, public.league_weeks, public.league_days, public.league_starts, public.league_results,
  public.league_groups, public.league_history, public.leagues, public.league_members from anon, authenticated;

-- The Edge Function "league" works with the service role: it reads the player, and writes the day's
-- draw, the start of a session and its score. Nothing else is granted on the tables.
grant select on public.league_players to service_role;
grant select, insert on public.league_days, public.league_starts, public.league_results to service_role;

-- ---------------------------------------------------------------- the calendar
create or replace function public.league_today() returns date language sql stable set search_path = '' as
$$ select (now() at time zone 'America/New_York')::date $$;
create or replace function public.league_minute() returns int language sql stable set search_path = '' as
$$ select (extract(hour from now() at time zone 'America/New_York') * 60 + extract(minute from now() at time zone 'America/New_York'))::int $$;

-- ---------------------------------------------------------------- bots
-- What a bot does on a day, from its id and the date alone: whether it plays, at what minute of
-- the New York day, and its points (its skill plus noise of about half a point).
create or replace function public.league_bot_roll(bot uuid, d date, skill real, out plays boolean, out minute int, out pts numeric)
language sql immutable set search_path = '' as $$
  with h as (select md5(bot::text || d::text) m),
       u as (select ('x' || substr(m, 1, 4))::bit(16)::int / 65535.0 a, ('x' || substr(m, 5, 4))::bit(16)::int / 65535.0 b,
                    ('x' || substr(m, 9, 4))::bit(16)::int / 65535.0 c, ('x' || substr(m, 13, 4))::bit(16)::int / 65535.0 e,
                    ('x' || substr(m, 17, 4))::bit(16)::int / 65535.0 f, ('x' || substr(m, 21, 4))::bit(16)::int / 65535.0 g from h)
  select f < 0.82, 420 + floor(g * 900)::int, round((skill + (a + b + c + e - 2) * 1.732 * 0.55)::numeric, 2) from u
$$;

create or replace function public.league_bots_play(w date, upto date, minute_now int) returns void
language sql security definer set search_path = '' as $$
  insert into public.league_results (player_id, day, points, fills)
  select p.id, w + i, b.pts, 0
  from public.league_groups g join public.league_players p on p.id = g.player_id and p.bot
  cross join generate_series(0, 4) i
  cross join lateral public.league_bot_roll(p.id, w + i, p.skill) b
  where g.week = w and w + i <= upto and b.plays and (w + i < upto or b.minute <= minute_now)
  on conflict do nothing
$$;

create or replace function public.league_make_bot(div smallint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  a text[] := array['quiet','long','short','delta','gamma','theta','vega','carry','basis','macro','tape','first','last','flat','mean','stop',
    'bid','open','close','north','blue','iron','paper','night','early','late','slow','fast','cold','calm','odd','even','deep','thin','wide','fair'];
  b text[] := array['alpha','gamma','book','trade','point','desk','print','hour','look','seller','buyer','hunt','curve','spread','tick','lot',
    'reader','wave','range','gap','pivot','hedge','float','yield','candle','signal','ledger','margin','vol','drift','fox','owl','heron','otter'];
  h text; id uuid; n int := 0;
begin
  loop
    h := a[1 + floor(random() * array_length(a, 1))::int] || case when random() < 0.7 then '_' else '' end || b[1 + floor(random() * array_length(b, 1))::int]
         || case when n > 3 or random() < 0.25 then (floor(random() * 90) + 10)::int::text else '' end;
    n := n + 1;
    begin
      insert into public.league_players (handle, handle_key, division, bot, skill)
      values (h, lower(h), div, true, ((3 - div) * 0.07 + (random() + random() + random() - 1.5) * 0.22)::real) returning league_players.id into id;
      return id;
    exception when unique_violation then null;
    end;
  end loop;
end $$;

-- A group holds 30: bots take the empty seats, and one leaves when the group is over 30.
create or replace function public.league_fill_group(w date, div smallint, g int) returns void
language plpgsql security definer set search_path = '' as $$
declare n int; b uuid;
begin
  select count(*) into n from public.league_groups where week = w and division = div and grp = g;
  while n < 30 loop
    select p.id into b from public.league_players p
      where p.bot and p.division = div and not exists (select 1 from public.league_groups x where x.week = w and x.player_id = p.id)
      order by random() limit 1;
    if b is null then b := public.league_make_bot(div); end if;
    insert into public.league_groups (week, player_id, division, grp) values (w, b, div, g);
    n := n + 1;
  end loop;
  while n > 30 loop
    delete from public.league_groups where week = w and player_id = (
      select x.player_id from public.league_groups x join public.league_players p on p.id = x.player_id
      where x.week = w and x.division = div and x.grp = g and p.bot order by random() limit 1);
    exit when not found;
    n := n - 1;
  end loop;
end $$;

-- ---------------------------------------------------------------- the week
-- Every member of a week with its points up to a day: the best four sessions of five.
create or replace function public.league_week_table(w date, vis date) returns table (player_id uuid, pts numeric, played int, d numeric[])
language sql stable security definer set search_path = '' as $$
  select g.player_id,
         coalesce(sum(r.points), 0) - case when count(r.points) = 5 then min(r.points) else 0 end,
         count(r.points)::int,
         array(select (select r2.points from public.league_results r2 where r2.player_id = g.player_id and r2.day = w + i and r2.day <= vis)
               from generate_series(0, 4) i order by i)
  from public.league_groups g
  left join public.league_results r on r.player_id = g.player_id and r.day between w and w + 4 and r.day <= vis
  where g.week = w group by g.player_id
$$;

-- Opens the current week once: closes the week before (places, who goes up and down) and seats
-- one group of bots in each division.
create or replace function public.league_ensure_week() returns date
language plpgsql security definer set search_path = '' as $$
declare w date := date_trunc('week', public.league_today())::date; prev date; dv int;
begin
  if exists (select 1 from public.league_weeks where week = w) then return w; end if;
  perform pg_advisory_xact_lock(74120611);
  if exists (select 1 from public.league_weeks where week = w) then return w; end if;
  select max(week) into prev from public.league_weeks where week < w;
  if prev is not null and not exists (select 1 from public.league_history where week = prev) then
    perform public.league_bots_play(prev, prev + 4, 1440);
    insert into public.league_history (week, player_id, division, grp, place, of, points, played, moved)
    select prev, t.player_id, t.division, t.grp, t.place, t.n, t.pts, t.played,
           case when t.place <= 5 and t.played > 0 and t.division > 1 then 1 when t.place > t.n - 5 and t.division < 5 then -1 else 0 end
    from (select g.player_id, g.division, g.grp, x.pts, x.played,
                 row_number() over (partition by g.division, g.grp order by (x.played > 0) desc, x.pts desc, p.created_at, p.id) place,
                 count(*) over (partition by g.division, g.grp) n
          from public.league_groups g join public.league_week_table(prev, prev + 6) x on x.player_id = g.player_id
          join public.league_players p on p.id = g.player_id where g.week = prev) t;
    update public.league_players p set division = p.division - h.moved
      from public.league_history h where h.week = prev and h.player_id = p.id and h.moved <> 0;
  end if;
  insert into public.league_weeks (week) values (w);
  for dv in 1..5 loop perform public.league_fill_group(w, dv::smallint, 1); end loop;
  return w;
end $$;

-- Seats a player in a group of their division for the week, if they have no seat yet.
create or replace function public.league_enter(pid uuid, w date) returns void
language plpgsql security definer set search_path = '' as $$
declare dv smallint; g int;
begin
  if exists (select 1 from public.league_groups where week = w and player_id = pid) then return; end if;
  perform pg_advisory_xact_lock(74120612);
  if exists (select 1 from public.league_groups where week = w and player_id = pid) then return; end if;
  select division into dv from public.league_players where id = pid;
  select s.grp into g from (select x.grp, count(*) filter (where not p.bot) people from public.league_groups x
      join public.league_players p on p.id = x.player_id where x.week = w and x.division = dv group by x.grp) s
    where s.people < 30 order by s.grp limit 1;
  if g is null then select coalesce(max(grp), 0) + 1 into g from public.league_groups where week = w and division = dv; end if;
  insert into public.league_groups (week, player_id, division, grp) values (w, pid, dv, g);
  perform public.league_fill_group(w, dv, g);
end $$;

-- A group's table as JSON, with each place and the place the day before.
create or replace function public.league_group_rows(w date, dv smallint, g int, vis date, pid uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('h', t.handle, 'b', t.bot, 'me', t.id = pid, 'p', t.pts, 'n', t.played, 'd', to_jsonb(t.d),
                                               'place', t.place, 'was', case when t.yn > 0 then t.was end) order by t.place), '[]'::jsonb)
  from (select p.id, p.handle, p.bot, x.pts, x.played, x.d, y.played yn,
               row_number() over (order by (x.played > 0) desc, x.pts desc, p.created_at, p.id) place,
               row_number() over (order by (y.played > 0) desc, y.pts desc, p.created_at, p.id) was
        from public.league_groups lg join public.league_players p on p.id = lg.player_id
        join public.league_week_table(w, vis) x on x.player_id = p.id
        join public.league_week_table(w, vis - 1) y on y.player_id = p.id
        where lg.week = w and lg.division = dv and lg.grp = g) t
$$;

-- ---------------------------------------------------------------- what the page reads
-- Everything the page shows about the reader: the day, their seat and group, their record.
-- Signed out, or with no public name yet: the first group of the last division, to look at.
create or replace function public.league_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); w date; today date := public.league_today(); open boolean; vis date;
  me public.league_players; seat public.league_groups; res jsonb; played boolean := false; streak int := 0; dd date; yr jsonb; best jsonb;
begin
  w := public.league_ensure_week();
  open := extract(isodow from today) <= 5;
  perform public.league_bots_play(w, today, public.league_minute());
  if uid is not null then select * into me from public.league_players where user_id = uid; end if;
  res := jsonb_build_object('signed', uid is not null, 'day', today, 'week', w, 'open', open,
                            'groups', (select jsonb_object_agg(division, n) from (select division, count(distinct grp) n from public.league_groups where week = w group by division) s));
  if me.id is null then
    return res || jsonb_build_object('player', null, 'group', jsonb_build_object('division', 5, 'grp', 1,
      'rows', public.league_group_rows(w, 5::smallint, 1, today - 1, null)));
  end if;
  perform public.league_enter(me.id, w);
  select * into seat from public.league_groups where week = w and player_id = me.id;
  played := exists (select 1 from public.league_results where player_id = me.id and day = today);
  vis := case when played or not open then today else today - 1 end;
  -- the run of league days played, ending today or on the league day before
  dd := today;
  if not played then dd := dd - 1; end if;
  loop
    while extract(isodow from dd) > 5 loop dd := dd - 1; end loop;
    exit when not exists (select 1 from public.league_results where player_id = me.id and day = dd) or streak >= 400;
    streak := streak + 1; dd := dd - 1;
  end loop;
  select jsonb_build_object('p', s.pts, 'n', s.n, 'rank', s.rk, 'of', s.total) into yr from (
    select r.player_id, sum(r.points) pts, count(*) n, rank() over (order by sum(r.points) desc) rk, count(*) over () total
    from public.league_results r where r.day >= date_trunc('year', today)::date and r.day <= vis group by r.player_id) s where s.player_id = me.id;
  select jsonb_build_object('p', r.points, 'day', r.day) into best from public.league_results r where r.player_id = me.id order by r.points desc, r.day limit 1;
  return res || jsonb_build_object(
    'player', jsonb_build_object('handle', me.handle, 'division', me.division),
    'today', jsonb_build_object('played', played, 'started', exists (select 1 from public.league_starts where player_id = me.id and day = today),
                                'p', (select points from public.league_results where player_id = me.id and day = today)),
    'group', jsonb_build_object('division', seat.division, 'grp', seat.grp, 'rows', public.league_group_rows(w, seat.division, seat.grp, vis, me.id)),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('week', h.week, 'division', h.division, 'place', h.place, 'of', h.of, 'p', h.points, 'moved', h.moved) order by h.week desc), '[]'::jsonb)
                from (select * from public.league_history where player_id = me.id order by week desc limit 6) h),
    'streak', streak, 'year', yr, 'best', best);
end $$;

-- Everyone, over a day, a month or a year: the first 50 and the reader. The day's table opens
-- to a reader once they have played it.
create or replace function public.league_table(per text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); today date := public.league_today(); pid uuid; played boolean := false; open boolean; vis date; a date; rows jsonb; mine jsonb; total int;
begin
  perform public.league_ensure_week();
  perform public.league_bots_play(date_trunc('week', today)::date, today, public.league_minute());
  open := extract(isodow from today) <= 5;
  if uid is not null then select id into pid from public.league_players where user_id = uid; end if;
  if pid is not null then played := exists (select 1 from public.league_results where player_id = pid and day = today); end if;
  vis := case when played or not open then today else today - 1 end;
  if per = 'day' then
    a := today; while extract(isodow from a) > 5 loop a := a - 1; end loop;
    if open and not played then return jsonb_build_object('locked', true, 'day', a); end if;
  elsif per = 'month' then a := date_trunc('month', today)::date;
  else a := date_trunc('year', today)::date; end if;
  with s as (select p.id, p.handle, p.bot, p.division, sum(r.points) pts, count(*) n,
                    rank() over (order by sum(r.points) desc) rk, count(*) over () total
             from public.league_results r join public.league_players p on p.id = r.player_id
             where r.day >= a and r.day <= vis group by p.id)
  select (select coalesce(jsonb_agg(jsonb_build_object('h', handle, 'b', bot, 'dv', division, 'p', pts, 'n', n, 'place', rk, 'me', id = pid) order by rk, handle), '[]'::jsonb) from (select * from s order by rk, handle limit 50) q),
         (select jsonb_build_object('h', handle, 'dv', division, 'p', pts, 'n', n, 'place', rk) from s where id = pid),
         (select max(s.total) from s)
    into rows, mine, total;
  return jsonb_build_object('rows', rows, 'me', mine, 'of', coalesce(total, 0), 'from', a);
end $$;

-- ---------------------------------------------------------------- the reader's own name
create or replace function public.league_set_handle(h text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); k text := lower(btrim(coalesce(h, '')));
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  if k !~ '^[a-z0-9_.]{3,20}$' then return jsonb_build_object('error', 'shape'); end if;
  if k ~ '(andra|admin|moderator|support|official|^bot|bot$)' then return jsonb_build_object('error', 'taken'); end if;
  begin
    insert into public.league_players (user_id, handle, handle_key) values (uid, btrim(h), k)
      on conflict (user_id) do update set handle = excluded.handle, handle_key = excluded.handle_key;
  exception when unique_violation then return jsonb_build_object('error', 'taken');
  end;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- leagues among friends
create or replace function public.league_code() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::int, 1), '') from generate_series(1, 8)
$$;

-- The reader's leagues, and one of them as a table over a day, the week, a month or a year.
create or replace function public.league_mine(lid uuid, per text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); today date := public.league_today(); pid uuid; played boolean; open boolean; vis date; w date; a date; z date; list jsonb; view jsonb; pick uuid := lid;
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  select id into pid from public.league_players where user_id = uid;
  if pid is null then return jsonb_build_object('leagues', '[]'::jsonb); end if;
  w := public.league_ensure_week();
  open := extract(isodow from today) <= 5;
  played := exists (select 1 from public.league_results where player_id = pid and day = today);
  vis := case when played or not open then today else today - 1 end;
  with pts as (select m.league_id, m.player_id, coalesce(sum(r.points), 0) - case when count(r.points) = 5 then min(r.points) else 0 end p
               from public.league_members m left join public.league_results r on r.player_id = m.player_id and r.day between w and w + 4 and r.day <= vis
               where m.league_id in (select league_id from public.league_members where player_id = pid) group by m.league_id, m.player_id),
       rk as (select league_id, player_id, rank() over (partition by league_id order by p desc) place, count(*) over (partition by league_id) n from pts)
  select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'n', rk.n, 'place', rk.place, 'mine', l.owner = pid) order by l.created_at), '[]'::jsonb)
    into list from rk join public.leagues l on l.id = rk.league_id where rk.player_id = pid;
  if pick is null then select (list -> 0 ->> 'id')::uuid into pick; end if;
  if pick is not null and exists (select 1 from public.league_members where league_id = pick and player_id = pid) then
    if per = 'day' then a := today; while extract(isodow from a) > 5 loop a := a - 1; end loop; z := a;
    elsif per = 'month' then a := date_trunc('month', today)::date; z := today;
    elsif per = 'year' then a := date_trunc('year', today)::date; z := today;
    else a := w; z := w + 4; end if;
    select jsonb_build_object('id', l.id, 'name', l.name, 'code', l.code, 'mine', l.owner = pid, 'per', per,
        'locked', per = 'day' and open and not played,
        'rows', (select coalesce(jsonb_agg(jsonb_build_object('h', t.handle, 'dv', t.division, 'me', t.id = pid, 'p', t.p, 'n', t.n, 'd', to_jsonb(t.d)) order by (t.n > 0) desc, t.p desc, t.handle), '[]'::jsonb)
                 from (select p.id, p.handle, p.division, count(r.points)::int n,
                              coalesce(sum(r.points), 0) - case when per = 'week' and count(r.points) = 5 then min(r.points) else 0 end p,
                              array(select (select r2.points from public.league_results r2 where r2.player_id = p.id and r2.day = w + i and r2.day <= vis) from generate_series(0, 4) i order by i) d
                       from public.league_members m join public.league_players p on p.id = m.player_id
                       left join public.league_results r on r.player_id = p.id and r.day between a and z and r.day <= vis
                       where m.league_id = l.id group by p.id) t))
      into view from public.leagues l where l.id = pick;
  end if;
  return jsonb_build_object('leagues', list, 'view', view);
end $$;

create or replace function public.league_create(nm text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pid uuid; n text := btrim(regexp_replace(coalesce(nm, ''), '\s+', ' ', 'g')); lid uuid; c text;
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  select id into pid from public.league_players where user_id = uid;
  if pid is null then return jsonb_build_object('error', 'name'); end if;
  if char_length(n) < 3 or char_length(n) > 40 or n ~ '[<>]' then return jsonb_build_object('error', 'shape'); end if;
  if (select count(*) from public.leagues where owner = pid) >= 10 then return jsonb_build_object('error', 'many'); end if;
  loop
    c := public.league_code();
    begin insert into public.leagues (name, code, owner) values (n, c, pid) returning id into lid; exit;
    exception when unique_violation then null; end;
  end loop;
  insert into public.league_members (league_id, player_id) values (lid, pid);
  return jsonb_build_object('ok', true, 'id', lid);
end $$;

create or replace function public.league_join(c text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pid uuid; lid uuid; k text := upper(regexp_replace(coalesce(c, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  select id into pid from public.league_players where user_id = uid;
  if pid is null then return jsonb_build_object('error', 'name'); end if;
  select id into lid from public.leagues where code = k;
  if lid is null then return jsonb_build_object('error', 'code'); end if;
  if exists (select 1 from public.league_members where league_id = lid and player_id = pid) then return jsonb_build_object('ok', true, 'id', lid); end if;
  if (select count(*) from public.league_members where league_id = lid) >= 50 then return jsonb_build_object('error', 'full'); end if;
  insert into public.league_members (league_id, player_id) values (lid, pid);
  return jsonb_build_object('ok', true, 'id', lid);
end $$;

-- Leaving the league you started closes it for everyone.
create or replace function public.league_leave(lid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pid uuid;
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  select id into pid from public.league_players where user_id = uid;
  if exists (select 1 from public.leagues where id = lid and owner = pid) then delete from public.leagues where id = lid;
  else delete from public.league_members where league_id = lid and player_id = pid; end if;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.league_recode(lid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pid uuid; c text;
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  select id into pid from public.league_players where user_id = uid;
  if not exists (select 1 from public.leagues where id = lid and owner = pid) then return jsonb_build_object('error', 'owner'); end if;
  loop
    c := public.league_code();
    begin update public.leagues set code = c where id = lid; exit;
    exception when unique_violation then null; end;
  end loop;
  return jsonb_build_object('ok', true, 'code', c);
end $$;

-- ---------------------------------------------------------------- who may call what
revoke execute on function public.league_today(), public.league_minute(), public.league_bot_roll(uuid, date, real),
  public.league_bots_play(date, date, int), public.league_make_bot(smallint), public.league_fill_group(date, smallint, int),
  public.league_week_table(date, date), public.league_ensure_week(), public.league_enter(uuid, date),
  public.league_group_rows(date, smallint, int, date, uuid), public.league_code(),
  public.league_state(), public.league_table(text), public.league_set_handle(text), public.league_mine(uuid, text),
  public.league_create(text), public.league_join(text), public.league_leave(uuid), public.league_recode(uuid)
  from public, anon, authenticated;
grant execute on function public.league_state(), public.league_table(text) to anon, authenticated;
grant execute on function public.league_set_handle(text), public.league_mine(uuid, text), public.league_create(text),
  public.league_join(text), public.league_leave(uuid), public.league_recode(uuid) to authenticated;

-- ================================================================ added 3 Dec 2026
-- Live sessions: the day's secret, the fills the server makes, administrators, and players shut out.
alter table public.league_days add column if not exists seed text;
alter table public.league_players add column if not exists banned boolean not null default false;
create table if not exists public.league_fills (
  player_id uuid not null references public.league_players(id) on delete cascade,
  day date not null, seq smallint not null, bar smallint not null, k text not null, sd smallint not null,
  q numeric not null, price numeric not null, at timestamptz not null default now(), primary key (player_id, day, seq));
create table if not exists public.league_admins (user_id uuid primary key references auth.users(id) on delete cascade);
alter table public.league_fills enable row level security;
alter table public.league_admins enable row level security;
revoke all on public.league_fills, public.league_admins from anon, authenticated;
grant select, insert on public.league_fills to service_role;
grant select on public.league_admins, public.league_results, public.league_days to service_role;
grant update (seed) on public.league_days to service_role;

create or replace function public.league_is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.league_admins where user_id = auth.uid()) $$;

-- What the page needs besides league_state: whether the reader is an administrator or shut out, and
-- the best session by a person on the last league day that is over.
create or replace function public.league_extra() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare today date := public.league_today(); d date; w jsonb;
begin
  select max(r.day) into d from public.league_results r join public.league_players p on p.id = r.player_id where r.day < today and not p.bot and not p.banned;
  if d is not null then
    select jsonb_build_object('h', p.handle, 'p', r.points, 'day', r.day) into w from public.league_results r join public.league_players p on p.id = r.player_id
      where r.day = d and not p.bot and not p.banned order by r.points desc, r.at limit 1;
  end if;
  return jsonb_build_object('admin', public.league_is_admin(),
    'banned', coalesce((select banned from public.league_players where user_id = auth.uid()), false), 'winner', w);
end $$;

-- A player's page: their division, their weeks, their sessions and what they have won. Today's score
-- of another player is shown only to a reader who has played today.
create or replace function public.league_profile(h text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare today date := public.league_today(); p public.league_players; me uuid; vis date; own boolean; open boolean := extract(isodow from public.league_today()) <= 5;
begin
  select * into p from public.league_players where handle_key = lower(btrim(coalesce(h, '')));
  if p.id is null or (p.banned and not public.league_is_admin()) then return jsonb_build_object('error', 'none'); end if;
  select id into me from public.league_players where user_id = auth.uid();
  own := me is not null and me = p.id;
  vis := case when own or not open or (me is not null and exists (select 1 from public.league_results where player_id = me and day = today)) then today else today - 1 end;
  return jsonb_build_object('handle', p.handle, 'bot', p.bot, 'division', p.division, 'since', p.created_at::date, 'own', own, 'banned', p.banned, 'today', today,
    'stats', (select jsonb_build_object('n', count(*), 'total', coalesce(sum(points), 0), 'avg', avg(points), 'best', max(points), 'worst', min(points),
                'won', count(*) filter (where points > 0)) from public.league_results where player_id = p.id and day <= vis),
    'year', (select jsonb_build_object('p', s.pts, 'rank', s.rk, 'of', s.total) from (
               select r.player_id, sum(r.points) pts, rank() over (order by sum(r.points) desc) rk, count(*) over () total
               from public.league_results r where r.day >= date_trunc('year', today)::date and r.day <= vis group by r.player_id) s where s.player_id = p.id),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('day', day, 'p', points, 'ret', ret, 'f', fills) order by day desc), '[]'::jsonb)
                 from (select * from public.league_results where player_id = p.id and day <= vis order by day desc limit 60) s),
    'weeks', (select coalesce(jsonb_agg(jsonb_build_object('week', week, 'division', division, 'place', place, 'of', of, 'p', points, 'moved', moved) order by week desc), '[]'::jsonb)
              from (select * from public.league_history where player_id = p.id order by week desc limit 26) x),
    'honours', jsonb_build_object(
      'weeks', (select count(*) from public.league_history where player_id = p.id and place = 1 and played > 0),
      'ups', (select count(*) from public.league_history where player_id = p.id and moved > 0),
      'months', (select coalesce(jsonb_agg(to_char(m, 'YYYY-MM') order by m), '[]'::jsonb) from (
                   select m, (select r.player_id from public.league_results r join public.league_players q on q.id = r.player_id
                              where not q.bot and not q.banned and r.day >= m and r.day < (m + interval '1 month')::date group by r.player_id order by sum(r.points) desc limit 1) champ
                   from (select distinct date_trunc('month', day)::date m from public.league_results where player_id = p.id and day < date_trunc('month', today)::date) ms) c where c.champ = p.id)));
end $$;

-- The roll of honour: the first three people of each month and of each year (a month or a year still
-- running is marked open).
create or replace function public.league_honours() returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (select public.league_today() today),
  r as (select r.player_id, r.day, r.points from public.league_results r join public.league_players p on p.id = r.player_id, t where not p.bot and not p.banned and r.day < t.today),
  m as (select a.*, row_number() over (partition by per order by pts desc) rk from (select date_trunc('month', day)::date per, player_id, sum(points) pts, count(*) n from r group by 1, 2) a),
  y as (select a.*, row_number() over (partition by per order by pts desc) rk from (select date_trunc('year', day)::date per, player_id, sum(points) pts, count(*) n from r group by 1, 2) a)
  select jsonb_build_object(
    'months', (select coalesce(jsonb_agg(x order by x ->> 'per' desc), '[]'::jsonb) from (
       select jsonb_build_object('per', to_char(per, 'YYYY-MM'), 'open', per = date_trunc('month', (select today from t))::date,
         'top', jsonb_agg(jsonb_build_object('h', p.handle, 'p', pts, 'n', n) order by rk)) x from m join public.league_players p on p.id = m.player_id where rk <= 3 group by per) q),
    'years', (select coalesce(jsonb_agg(x order by x ->> 'per' desc), '[]'::jsonb) from (
       select jsonb_build_object('per', to_char(per, 'YYYY'), 'open', per = date_trunc('year', (select today from t))::date,
         'top', jsonb_agg(jsonb_build_object('h', p.handle, 'p', pts, 'n', n) order by rk)) x from y join public.league_players p on p.id = y.player_id where rk <= 3 group by per) q))
$$;

-- The player who started a league, or an administrator, takes a member out of it.
create or replace function public.league_expel(lid uuid, h text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pid uuid; tgt uuid;
begin
  if auth.uid() is null then return jsonb_build_object('error', 'signin'); end if;
  select id into pid from public.league_players where user_id = auth.uid();
  if not (public.league_is_admin() or exists (select 1 from public.leagues where id = lid and owner = pid)) then return jsonb_build_object('error', 'owner'); end if;
  select id into tgt from public.league_players where handle_key = lower(btrim(coalesce(h, '')));
  if tgt is null or exists (select 1 from public.leagues where id = lid and owner = tgt) then return jsonb_build_object('error', 'none'); end if;
  delete from public.league_members where league_id = lid and player_id = tgt;
  return jsonb_build_object('ok', true);
end $$;

-- An administrator shuts a player out of the leagues: their scores, their seat and their leagues go,
-- and they cannot play again until let back in. Letting them back restores nothing.
create or replace function public.league_admin_ban(h text, shut boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare tgt uuid;
begin
  if not public.league_is_admin() then return jsonb_build_object('error', 'admin'); end if;
  select id into tgt from public.league_players where handle_key = lower(btrim(coalesce(h, ''))) and not bot;
  if tgt is null then return jsonb_build_object('error', 'none'); end if;
  update public.league_players set banned = shut where id = tgt;
  if shut then
    delete from public.league_results where player_id = tgt;
    delete from public.league_fills where player_id = tgt;
    delete from public.league_groups where player_id = tgt;
    delete from public.league_members where player_id = tgt;
    delete from public.leagues where owner = tgt;
  end if;
  return jsonb_build_object('ok', true);
end $$;

revoke execute on function public.league_is_admin(), public.league_extra(), public.league_profile(text), public.league_honours(),
  public.league_expel(uuid, text), public.league_admin_ban(text, boolean) from public, anon, authenticated;
grant execute on function public.league_extra(), public.league_profile(text), public.league_honours() to anon, authenticated;
grant execute on function public.league_expel(uuid, text), public.league_admin_ban(text, boolean) to authenticated;

-- A player's place this week, for the share card (the Edge Function "league-card" draws it).
create or replace function public.league_card(h text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.league_players; w date := date_trunc('week', public.league_today())::date; s public.league_groups; r record;
begin
  select * into p from public.league_players where handle_key = lower(btrim(coalesce(h, ''))) and not bot and not banned;
  if p.id is null then return null; end if;
  select * into s from public.league_groups where week = w and player_id = p.id;
  if s.player_id is null then
    return jsonb_build_object('handle', p.handle, 'division', p.division, 'place', 0, 'of', 30, 'pts', 0, 'played', 0, 'week', extract(week from w)::int);
  end if;
  select t.place, t.n, t.pts, t.played into r from (
    select g.player_id, x.pts, x.played, row_number() over (order by (x.played > 0) desc, x.pts desc, q.created_at, q.id) place, count(*) over () n
    from public.league_groups g join public.league_week_table(w, w + 6) x on x.player_id = g.player_id join public.league_players q on q.id = g.player_id
    where g.week = w and g.division = s.division and g.grp = s.grp) t where t.player_id = p.id;
  return jsonb_build_object('handle', p.handle, 'division', s.division, 'place', r.place, 'of', r.n, 'pts', r.pts, 'played', r.played, 'week', extract(week from w)::int);
end $$;
revoke execute on function public.league_card(text) from public, anon, authenticated;
grant execute on function public.league_card(text) to service_role;

-- ================================================================ added 6 Dec 2026
-- Reserved names (andra, admin, official...) stay closed to players but open to administrators, so the
-- owner can talk in the Forum as the site.
create or replace function public.league_set_handle(h text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); k text := lower(btrim(coalesce(h, '')));
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  if k !~ '^[a-z0-9_.]{3,20}$' then return jsonb_build_object('error', 'shape'); end if;
  if k ~ '(andra|admin|moderator|support|official|^bot|bot$)'
     and not exists (select 1 from public.league_admins where user_id = uid) then return jsonb_build_object('error', 'taken'); end if;
  begin
    insert into public.league_players (user_id, handle, handle_key) values (uid, btrim(h), k)
      on conflict (user_id) do update set handle = excluded.handle, handle_key = excluded.handle_key;
  exception when unique_violation then return jsonb_build_object('error', 'taken');
  end;
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ added 13 Dec 2026 (security hardening)
-- Persistent bans. An administrator's ban must survive the banned reader deleting and recreating their
-- account (delete_account cascades league_players, which previously also removed the ban). The row is
-- keyed by a hash of the email, not by user_id, so the ban outlives the account; league_set_handle()
-- refuses to create a new player for a banned email. A different email still evades it, so this stops
-- casual evasion, not a determined one.
create table if not exists public.league_bans (
  email_hash text primary key,
  at timestamptz not null default now()
);
alter table public.league_bans enable row level security;
revoke all on public.league_bans from anon, authenticated;

-- The hash a ban is keyed by: the lowercased email, hashed. md5 is enough to recognise the same address
-- again; it is not meant to hide it. Only the definer functions below ever read auth.users.
create or replace function public.league_email_hash(uid uuid) returns text
language sql stable security definer set search_path = '' as $$
  select md5(lower(u.email)) from auth.users u where u.id = uid
$$;
revoke execute on function public.league_email_hash(uuid) from public, anon, authenticated;

-- An administrator shuts a player out (as before), and now also records a persistent ban by email; letting
-- them back lifts it. (Replaces the earlier league_admin_ban.)
create or replace function public.league_admin_ban(h text, shut boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare tgt uuid; uid uuid; eh text;
begin
  if not public.league_is_admin() then return jsonb_build_object('error', 'admin'); end if;
  select id, user_id into tgt, uid from public.league_players where handle_key = lower(btrim(coalesce(h, ''))) and not bot;
  if tgt is null then return jsonb_build_object('error', 'none'); end if;
  update public.league_players set banned = shut where id = tgt;
  eh := public.league_email_hash(uid);
  if shut then
    if eh is not null then insert into public.league_bans (email_hash) values (eh) on conflict do nothing; end if;
    delete from public.league_results where player_id = tgt;
    delete from public.league_fills where player_id = tgt;
    delete from public.league_groups where player_id = tgt;
    delete from public.league_members where player_id = tgt;
    delete from public.leagues where owner = tgt;
  else
    if eh is not null then delete from public.league_bans where email_hash = eh; end if;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- Choosing a public name also creates the player row the first time. A banned email may not create a new
-- one. (Replaces the 6 Dec league_set_handle; same behaviour otherwise.)
create or replace function public.league_set_handle(h text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); k text := lower(btrim(coalesce(h, '')));
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  if k !~ '^[a-z0-9_.]{3,20}$' then return jsonb_build_object('error', 'shape'); end if;
  if k ~ '(andra|admin|moderator|support|official|^bot|bot$)'
     and not exists (select 1 from public.league_admins where user_id = uid) then return jsonb_build_object('error', 'taken'); end if;
  if not exists (select 1 from public.league_players where user_id = uid)
     and exists (select 1 from public.league_bans b where b.email_hash = public.league_email_hash(uid)) then
    return jsonb_build_object('error', 'banned');
  end if;
  begin
    insert into public.league_players (user_id, handle, handle_key) values (uid, btrim(h), k)
      on conflict (user_id) do update set handle = excluded.handle, handle_key = excluded.handle_key;
  exception when unique_violation then return jsonb_build_object('error', 'taken');
  end;
  return jsonb_build_object('ok', true);
end $$;
