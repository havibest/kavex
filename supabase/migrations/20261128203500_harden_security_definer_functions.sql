-- Keep internal SECURITY DEFINER helpers outside the exposed PostgREST public schema.
-- The role-check helper remains callable by authenticated users because existing RLS
-- policies rely on it; clients cannot mutate user_roles.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

alter function public.kavex_has_role(text[]) set schema private;
alter function public.kavex_assert_balanced_ledger_group() set schema private;

revoke all on function private.kavex_has_role(text[]) from public, anon;
grant execute on function private.kavex_has_role(text[]) to authenticated;

-- This function is only invoked by the ledger constraint trigger, never by a client RPC.
revoke all on function private.kavex_assert_balanced_ledger_group() from public, anon, authenticated;

-- Supabase's DDL event trigger uses this helper internally; client RPC access is unnecessary.
revoke all on function public.rls_auto_enable() from public, anon, authenticated;
