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
