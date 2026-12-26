-- Market Map: the places a reader follows, and the alerts already sent to them (owner-approved, 26 Dec 2026).
-- The page (assets/market-map.js) calls map_follow and map_follows with the reader's own session; the Edge Function
-- map-alerts (supabase/functions/map-alerts/) reads the tables with the service role and writes the emails.
-- Row-level security is on with no policy: nobody else reads them. Deleting the account deletes the rows.
-- Paste it in the SQL Editor and run it once; it can be run again after a change.

create table if not exists public.map_follows (
  user_id uuid not null references auth.users (id) on delete cascade,
  place text not null check (place ~ '^[a-z]{2,12}:-?[0-9]{1,3}\.[0-9]{3},-?[0-9]{1,2}\.[0-9]{3}$'),
  name text not null check (char_length(name) between 1 and 120),
  lon double precision not null check (lon between -180 and 180),
  lat double precision not null check (lat between -90 and 90),
  lang text not null default 'en' check (lang in ('en', 'es', 'pt', 'fr', 'de')),
  created_at timestamptz not null default now(),
  primary key (user_id, place)
);

-- One row for each thing a reader has been told about a place, so it is told once.
create table if not exists public.map_alerts (
  user_id uuid not null references auth.users (id) on delete cascade,
  place text not null,
  event text not null check (char_length(event) <= 120),
  sent_at timestamptz not null default now(),
  primary key (user_id, place, event)
);
create index if not exists map_alerts_sent on public.map_alerts (sent_at);

alter table public.map_follows enable row level security;
alter table public.map_alerts enable row level security;
revoke all on public.map_follows, public.map_alerts from anon, authenticated;
grant select, delete on public.map_follows to service_role;
grant select, insert, delete on public.map_alerts to service_role;

-- Follow a place, or stop: at most twenty a reader.
create or replace function public.map_follow(place text, name text, lon double precision, lat double precision, follow boolean, lang text)
returns jsonb language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare uid uuid := auth.uid(); n int;
begin
  if uid is null then return jsonb_build_object('error', 'signin'); end if;
  if follow is not true then
    delete from public.map_follows f where f.user_id = uid and f.place = map_follow.place;
    return jsonb_build_object('ok', true);
  end if;
  perform pg_advisory_xact_lock(hashtext('map_follow' || uid::text));
  select count(*) into n from public.map_follows f where f.user_id = uid and f.place <> map_follow.place;
  if n >= 20 then return jsonb_build_object('error', 'full'); end if;
  begin
    insert into public.map_follows as f (user_id, place, name, lon, lat, lang)
      values (uid, map_follow.place, btrim(regexp_replace(map_follow.name, '[[:cntrl:]]', ' ', 'g')), map_follow.lon, map_follow.lat,
              case when map_follow.lang in ('en', 'es', 'pt', 'fr', 'de') then map_follow.lang else 'en' end)
      on conflict (user_id, place) do update set name = excluded.name, lang = excluded.lang;
  exception when check_violation or not_null_violation then return jsonb_build_object('error', 'shape');
  end;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.map_follows() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('places', coalesce(jsonb_agg(f.place order by f.created_at), '[]'::jsonb))
    from public.map_follows f where f.user_id = auth.uid()
$$;

revoke execute on function public.map_follow(text, text, double precision, double precision, boolean, text), public.map_follows() from public, anon;
grant execute on function public.map_follow(text, text, double precision, double precision, boolean, text), public.map_follows() to authenticated;
