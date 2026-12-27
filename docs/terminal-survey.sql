-- Andra Markets: the survey on the terminal's features (terminal-features/; owner-approved mock, 27 Dec 2026:
-- docs/proposals/terminal-survey.html). Paste in the Supabase SQL Editor and run it once; it can be run again.
-- It needs no other file. Anyone may answer, with no account: nothing says who answered (no name, email, account
-- or address). id is a random number made in the reader's browser: sending again from it replaces the answers.
-- Row level security is on with no policy: the page can only send, through the function, and never read.
--
-- The results are for the owner alone, in the Supabase dashboard (Table Editor or SQL Editor):
--   select * from public.terminal_survey_count;   -- each feature, how many asked for it and their share
--   select * from public.terminal_survey_words;   -- what readers wrote, newest first

create table if not exists public.terminal_survey (
  id uuid primary key,
  picks text[] not null default '{}',
  own jsonb not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists terminal_survey_updated on public.terminal_survey (updated_at);
alter table public.terminal_survey enable row level security;
revoke all on public.terminal_survey from anon, authenticated;

-- Send or replace one reader's answers. picks: ["charts.drawing-tools", ...] (data/terminal_survey.json);
-- own: {"charts": "text", "last": "text"}, up to 500 characters each. Errors: shape, empty, slow.
create or replace function public.terminal_survey_send(id uuid, picks jsonb, own jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p text[]; o jsonb;
begin
  if terminal_survey_send.id is null or jsonb_typeof(picks) is distinct from 'array' or jsonb_typeof(own) is distinct from 'object' then
    return jsonb_build_object('error', 'shape');
  end if;
  if jsonb_array_length(picks) > 120 or (select count(*) from jsonb_object_keys(own)) > 13
     or exists (select 1 from jsonb_array_elements(picks) x where jsonb_typeof(x) <> 'string' or (x #>> '{}') !~ '^[a-z]+\.[a-z0-9-]{1,40}$')
     or exists (select 1 from jsonb_each(own) e where jsonb_typeof(e.value) <> 'string' or char_length(e.value #>> '{}') > 500
                or e.key not in ('markets', 'charts', 'live', 'research', 'valuation', 'ideas', 'news', 'macro', 'portfolio', 'ai', 'workspace', 'community', 'last')) then
    return jsonb_build_object('error', 'shape');
  end if;
  select coalesce(array_agg(distinct x order by x), '{}') into p from jsonb_array_elements_text(picks) x;
  select coalesce(jsonb_object_agg(e.key, btrim(e.value)), '{}') into o from jsonb_each_text(own) e where btrim(e.value) <> '';
  if p = '{}' and o = '{}' then return jsonb_build_object('error', 'empty'); end if;
  -- a flood stops here: no more than 60 answers a minute from everyone together
  if (select count(*) from public.terminal_survey s where s.updated_at > now() - interval '1 minute') >= 60 then
    return jsonb_build_object('error', 'slow');
  end if;
  insert into public.terminal_survey as s (id, picks, own) values (terminal_survey_send.id, p, o)
    on conflict on constraint terminal_survey_pkey do update set picks = excluded.picks, own = excluded.own, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;
revoke execute on function public.terminal_survey_send(uuid, jsonb, jsonb) from public;
grant execute on function public.terminal_survey_send(uuid, jsonb, jsonb) to anon, authenticated;

create or replace view public.terminal_survey_count with (security_invoker = true) as
  select split_part(f, '.', 1) as question, split_part(f, '.', 2) as feature, count(*) as people,
         round(100.0 * count(*) / (select count(*) from public.terminal_survey), 1) as percent
  from public.terminal_survey s cross join unnest(s.picks) f group by f order by people desc, f;
create or replace view public.terminal_survey_words with (security_invoker = true) as
  select s.updated_at, e.key as question, e.value as words
  from public.terminal_survey s cross join jsonb_each_text(s.own) e order by s.updated_at desc, e.key;
revoke all on public.terminal_survey_count, public.terminal_survey_words from anon, authenticated;
