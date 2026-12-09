-- Andra Markets accounts: run once in the Supabase SQL Editor (README, Accounts).
--
-- "Delete my account" on account/ calls this function. It deletes the row of
-- the signed-in reader in auth.users, and nothing else: auth.uid() is the
-- reader the request's own session belongs to, so nobody can delete another
-- account. Only signed-in readers may call it.

create or replace function public.delete_account()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from auth.users where id = auth.uid();
$$;

revoke execute on function public.delete_account() from public, anon;
grant execute on function public.delete_account() to authenticated;

-- ================================================================ added 9 Dec 2026
-- The reader's public name (the one chosen for the leagues and the Forum), so the
-- account page can greet them by it and not by their email address. It reads one
-- row, the caller's own, and changes nothing; null until a name is chosen.
-- Needs docs/leagues.sql (the table league_players).

create or replace function public.account_name()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select p.handle from public.league_players p where p.user_id = auth.uid();
$$;

revoke execute on function public.account_name() from public, anon;
grant execute on function public.account_name() to authenticated;
