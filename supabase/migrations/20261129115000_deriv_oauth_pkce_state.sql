-- Keep existing PAT-era rows distinguishable so the OAuth Edge Function can discard them without decrypting them.
alter table public.deriv_oauth_sessions
  add column if not exists credential_type text not null default 'pat';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'deriv_oauth_sessions_credential_type_check'
      and conrelid = 'public.deriv_oauth_sessions'::regclass
  ) then
    alter table public.deriv_oauth_sessions
      add constraint deriv_oauth_sessions_credential_type_check
      check (credential_type in ('pat', 'oauth'));
  end if;
end
$$;

-- OAuth state and encrypted PKCE verifier are short-lived, user-bound and single-use.
create table if not exists public.deriv_oauth_states (
  state_hash text primary key check (state_hash ~ '^[a-f0-9]{64}$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  encrypted_code_verifier text not null,
  encryption_iv text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

alter table public.deriv_oauth_states enable row level security;
revoke all on public.deriv_oauth_states from public, anon, authenticated;
grant select, insert, delete on public.deriv_oauth_states to service_role;
comment on table public.deriv_oauth_states is 'Server-only, short-lived, single-use Deriv OAuth state and encrypted PKCE verifier. Browser clients have no access.';
