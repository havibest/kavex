-- Deriv integration stores OAuth credentials only in a server-owned table.
-- The access token must be encrypted by the Edge Function before insertion.
create table if not exists public.deriv_oauth_sessions (
  user_id uuid primary key references auth.users(id) on delete cascade,
  encrypted_access_token text not null,
  encryption_iv text not null,
  allowed_account_ids jsonb not null default '[]'::jsonb,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);
alter table public.deriv_oauth_sessions enable row level security;
revoke all on public.deriv_oauth_sessions from public, anon, authenticated;
grant select, insert, update, delete on public.deriv_oauth_sessions to service_role;
comment on table public.deriv_oauth_sessions is 'Server-only encrypted Deriv OAuth credentials. No browser client has access; Edge Function must verify auth.uid and encrypt tokens.';

-- User-authored bot settings only; this table does not execute strategies or store Deriv market data.
create table if not exists public.ai_bot_configs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  strategy_type text not null check (strategy_type in ('TREND_MOMENTUM','MEAN_REVERSION','SMART_DCA','HYBRID_COPILOT','CUSTOM')),
  config jsonb not null default '{}'::jsonb,
  is_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);
alter table public.ai_bot_configs enable row level security;
drop policy if exists ai_bot_configs_own_select on public.ai_bot_configs;
create policy ai_bot_configs_own_select on public.ai_bot_configs for select to authenticated using (user_id = auth.uid());
drop policy if exists ai_bot_configs_own_insert on public.ai_bot_configs;
create policy ai_bot_configs_own_insert on public.ai_bot_configs for insert to authenticated with check (user_id = auth.uid());
drop policy if exists ai_bot_configs_own_update on public.ai_bot_configs;
create policy ai_bot_configs_own_update on public.ai_bot_configs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists ai_bot_configs_own_delete on public.ai_bot_configs;
create policy ai_bot_configs_own_delete on public.ai_bot_configs for delete to authenticated using (user_id = auth.uid());
grant select, insert, update, delete on public.ai_bot_configs to authenticated;
revoke all on public.ai_bot_configs from anon;
comment on table public.ai_bot_configs is 'User-authored strategy preferences only. Client writes here never authorize or trigger trades; market-derived content is not stored.';
