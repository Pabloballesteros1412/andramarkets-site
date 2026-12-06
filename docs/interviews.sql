-- Interview simulator: the reports kept in a reader's account (owner-approved mock, 6 Dec 2026,
-- docs/proposals/interviews.html). One row per finished mock interview, written from the browser
-- (assets/interview-sim.js) with the reader's own session, read back by the Your interviews page
-- (assets/your-interviews.js). Row-level security: a reader reads, adds and deletes only their own
-- rows; nobody else, the publishable key included, can read them. The answers are kept as text,
-- never as audio. Deleting the account deletes the rows (on delete cascade).
-- Applied as the migration "interview_reports".

create table if not exists public.interview_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  track text not null check (track in ('ib', 'st', 'am', 'pe', 'quant', 'fit')),
  minutes smallint not null check (minutes between 1 and 120),
  asked smallint not null check (asked between 1 and 50),
  score numeric(5, 2) not null check (score between 0 and 100),
  report jsonb not null check (pg_column_size(report) < 200000)
);

create index if not exists interview_reports_user on public.interview_reports (user_id, created_at desc);

alter table public.interview_reports enable row level security;

drop policy if exists "own reports: read" on public.interview_reports;
drop policy if exists "own reports: add" on public.interview_reports;
drop policy if exists "own reports: delete" on public.interview_reports;
create policy "own reports: read" on public.interview_reports for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "own reports: add" on public.interview_reports for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "own reports: delete" on public.interview_reports for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.interview_reports from anon;
grant select, insert, delete on public.interview_reports to authenticated;

-- At most 300 reports a reader: the oldest go when a new one comes in.
create or replace function public.interview_reports_trim() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.interview_reports
   where user_id = new.user_id
     and id in (select id from public.interview_reports where user_id = new.user_id
                order by created_at desc offset 300);
  return null;
end $$;
revoke all on function public.interview_reports_trim() from public, anon, authenticated;

drop trigger if exists interview_reports_trim on public.interview_reports;
create trigger interview_reports_trim after insert on public.interview_reports
  for each row execute function public.interview_reports_trim();
