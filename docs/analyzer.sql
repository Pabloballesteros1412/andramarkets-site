-- Andra Markets Filing Analyzer (analyzer/): the door of its closed preview, in the project's
-- Supabase database. Applied on 8 Dec 2026; kept here so the database can be rebuilt. Safe to
-- run again.
--
-- The page asks the Edge Function "filings" (supabase/functions/filings) for its data. The
-- function checks the reader's session and calls analyzer_access(); only the accounts listed
-- in analyzer_testers get an answer. The table has row level security and no policy, so no
-- reader can see or change it: accounts are added by hand, from the SQL editor:
--   insert into public.analyzer_testers (user_id) select id from auth.users where email = '...';
-- To open the analyzer to every signed-in reader, make analyzer_access() return true.

create table if not exists public.analyzer_testers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.analyzer_testers enable row level security;

create or replace function public.analyzer_access() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.analyzer_testers t where t.user_id = (select auth.uid())); $$;

revoke all on function public.analyzer_access() from public;
grant execute on function public.analyzer_access() to anon, authenticated;
