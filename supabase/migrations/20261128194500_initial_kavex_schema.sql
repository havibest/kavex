-- KAVEX initial schema. Additive only; no existing objects or user data are dropped.
create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone_e164 text,
  account_status text not null default 'PENDING_VERIFICATION' check (account_status in ('ACTIVE','SUSPENDED','PENDING_VERIFICATION')),
  display_currency text not null default 'USD' check (display_currency in ('USD','KES')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','support','finance_admin','super_admin')),
  granted_at timestamptz not null default now(),
  primary key (user_id, role)
);

create or replace function public.kavex_has_role(required_roles text[])
returns boolean language sql stable security definer set search_path = public, auth
as $$ select exists (select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = any(required_roles)); $$;
revoke all on function public.kavex_has_role(text[]) from public, anon;
grant execute on function public.kavex_has_role(text[]) to authenticated;

create table if not exists public.wallets (
  user_id uuid primary key references auth.users(id) on delete restrict,
  currency text not null default 'USD' check (currency = 'USD'),
  available_balance numeric(20,6) not null default 0 check (available_balance >= 0),
  reserved_balance numeric(20,6) not null default 0 check (reserved_balance >= 0),
  ai_allocated_balance numeric(20,6) not null default 0 check (ai_allocated_balance >= 0),
  total_deposited_usd numeric(20,6) not null default 0 check (total_deposited_usd >= 0),
  total_withdrawn_usd numeric(20,6) not null default 0 check (total_withdrawn_usd >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users(id) on delete restrict,
  account_code text not null unique,
  currency text not null check (currency in ('USD','KES')),
  account_type text not null check (account_type in ('ASSET','LIABILITY','REVENUE','EXPENSE','EQUITY')),
  created_at timestamptz not null default now()
);
create table if not exists public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null,
  account_id uuid not null references public.ledger_accounts(id) on delete restrict,
  user_id uuid references auth.users(id) on delete restrict,
  currency text not null check (currency in ('USD','KES')),
  debit numeric(20,6) not null default 0 check (debit >= 0),
  credit numeric(20,6) not null default 0 check (credit >= 0),
  description text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint ledger_entry_one_side check ((debit > 0 and credit = 0) or (credit > 0 and debit = 0))
);
create index if not exists ledger_entries_tx_idx on public.ledger_entries(transaction_id, currency);
create index if not exists ledger_entries_user_time_idx on public.ledger_entries(user_id, created_at desc);
create or replace function public.kavex_assert_balanced_ledger_group()
returns trigger language plpgsql security definer set search_path = public
as $$
begin
  if exists (
    select 1 from public.ledger_entries e
    where e.transaction_id = new.transaction_id
    group by e.currency
    having sum(e.debit) <> sum(e.credit)
  ) then raise exception 'Ledger transaction group must balance by currency'; end if;
  return null;
end;
$$;
drop trigger if exists ledger_entries_balanced_group on public.ledger_entries;
create constraint trigger ledger_entries_balanced_group
after insert or update on public.ledger_entries
deferrable initially deferred for each row execute function public.kavex_assert_balanced_ledger_group();

create table if not exists public.fx_rates (
  id uuid primary key default gen_random_uuid(),
  pair text not null default 'USD/KES' check (pair = 'USD/KES'),
  provider text not null,
  base_rate numeric(20,8) not null check (base_rate > 0),
  buy_spread_bps integer not null default 0 check (buy_spread_bps between 0 and 10000),
  sell_spread_bps integer not null default 0 check (sell_spread_bps between 0 and 10000),
  observed_at timestamptz not null,
  created_at timestamptz not null default now()
);
create table if not exists public.fx_quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  direction text not null check (direction in ('KES_TO_USD','USD_TO_KES')),
  input_amount numeric(20,6) not null check (input_amount > 0),
  base_rate numeric(20,8) not null check (base_rate > 0),
  applied_rate numeric(20,8) not null check (applied_rate > 0),
  fee_amount numeric(20,6) not null default 0 check (fee_amount >= 0),
  output_amount numeric(20,6) not null check (output_amount >= 0),
  status text not null default 'QUOTED' check (status in ('QUOTED','ACCEPTED','EXPIRED','CANCELLED')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists public.deposit_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  fx_quote_id uuid references public.fx_quotes(id) on delete restrict,
  idempotency_key text not null unique,
  provider text not null,
  provider_checkout_id text unique,
  kes_amount numeric(20,6) not null check (kes_amount > 0),
  net_usd_amount numeric(20,6) not null check (net_usd_amount >= 0),
  status text not null default 'INITIATED' check (status in ('INITIATED','PENDING','PROCESSING','COMPLETED','FAILED','REVERSED')),
  provider_receipt text,
  callback_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  fx_quote_id uuid references public.fx_quotes(id) on delete restrict,
  idempotency_key text not null unique,
  provider text not null,
  destination_reference text not null,
  usd_amount numeric(20,6) not null check (usd_amount > 0),
  kes_payout_amount numeric(20,6) not null check (kes_payout_amount >= 0),
  status text not null default 'INITIATED' check (status in ('INITIATED','PENDING','PROCESSING','COMPLETED','FAILED','REVERSED')),
  callback_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.instruments (
  id uuid primary key default gen_random_uuid(),
  symbol text not null unique,
  display_name text not null,
  asset_class text not null check (asset_class in ('STOCK','INDEX','COMMODITY','FX','CRYPTO')),
  quote_currency text not null default 'USD',
  is_enabled boolean not null default false,
  is_demo boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.market_candles (
  instrument_id uuid not null references public.instruments(id) on delete restrict,
  timeframe text not null,
  candle_at timestamptz not null,
  open numeric(20,8) not null check (open > 0),
  high numeric(20,8) not null check (high > 0),
  low numeric(20,8) not null check (low > 0),
  close numeric(20,8) not null check (close > 0),
  volume numeric(24,8) not null default 0 check (volume >= 0),
  source text not null default 'UNCONFIGURED',
  primary key (instrument_id, timeframe, candle_at),
  constraint valid_candle_range check (high >= greatest(open,close) and low <= least(open,close))
);
create table if not exists public.watchlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique(user_id, name)
);
create table if not exists public.watchlist_items (
  watchlist_id uuid not null references public.watchlists(id) on delete cascade,
  instrument_id uuid not null references public.instruments(id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (watchlist_id, instrument_id)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  instrument_id uuid not null references public.instruments(id) on delete restrict,
  side text not null check (side in ('BUY','SELL')),
  order_type text not null check (order_type in ('MARKET','LIMIT','STOP_LOSS','TAKE_PROFIT')),
  quantity numeric(24,8) not null check (quantity > 0),
  limit_price numeric(20,8) check (limit_price > 0),
  status text not null default 'PENDING' check (status in ('PENDING','OPEN','PARTIALLY_FILLED','FILLED','CANCELLED','REJECTED','EXPIRED')),
  execution_source text not null default 'MANUAL' check (execution_source in ('MANUAL','AI_SIGNAL','AI_BOT','PAPER')),
  ai_bot_id uuid,
  idempotency_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, idempotency_key)
);
create table if not exists public.positions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  instrument_id uuid not null references public.instruments(id) on delete restrict,
  ai_bot_id uuid,
  execution_source text not null default 'MANUAL' check (execution_source in ('MANUAL','AI_SIGNAL','AI_BOT','PAPER')),
  quantity numeric(24,8) not null default 0 check (quantity >= 0),
  average_entry_price numeric(20,8) not null default 0 check (average_entry_price >= 0),
  realized_pnl numeric(20,6) not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists positions_user_idx on public.positions(user_id, updated_at desc);
create table if not exists public.trades (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  order_id uuid references public.orders(id) on delete restrict,
  instrument_id uuid not null references public.instruments(id) on delete restrict,
  side text not null check (side in ('BUY','SELL')),
  quantity numeric(24,8) not null check (quantity > 0),
  execution_price numeric(20,8) not null check (execution_price > 0),
  fee numeric(20,6) not null default 0 check (fee >= 0),
  execution_source text not null check (execution_source in ('MANUAL','AI_SIGNAL','AI_BOT','PAPER')),
  ai_bot_id uuid,
  executed_at timestamptz not null default now()
);

create table if not exists public.ai_bots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete restrict,
  name text not null,
  strategy_type text not null check (strategy_type in ('TREND_MOMENTUM','MEAN_REVERSION','SMART_DCA','HYBRID_COPILOT','CUSTOM')),
  target_instruments text[] not null default '{}',
  allocated_capital_usd numeric(20,6) not null default 0 check (allocated_capital_usd >= 0),
  current_equity_usd numeric(20,6) not null default 0 check (current_equity_usd >= 0),
  realized_pnl_usd numeric(20,6) not null default 0,
  max_position_size_pct numeric(5,2) not null default 5 check (max_position_size_pct > 0 and max_position_size_pct <= 100),
  stop_loss_pct numeric(5,2) not null default 2 check (stop_loss_pct > 0 and stop_loss_pct <= 100),
  take_profit_pct numeric(5,2) not null default 4 check (take_profit_pct > 0 and take_profit_pct <= 100),
  daily_loss_limit_usd numeric(20,6) not null default 0 check (daily_loss_limit_usd >= 0),
  status text not null default 'PAUSED' check (status in ('ACTIVE','PAUSED','STOPPED_RISK_LIMIT','STOPPED')),
  last_evaluated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.ai_signals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  instrument_symbol text not null,
  side text not null check (side in ('BUY','SELL','HOLD')),
  confidence smallint not null check (confidence between 0 and 100),
  entry_zone jsonb,
  stop_loss_price numeric(20,8),
  take_profit_price numeric(20,8),
  rationale text not null,
  indicators jsonb not null default '{}'::jsonb,
  is_published boolean not null default false,
  generated_at timestamptz not null default now()
);
create table if not exists public.ai_bot_logs (
  id uuid primary key default gen_random_uuid(),
  bot_id uuid not null references public.ai_bots(id) on delete cascade,
  event_type text not null,
  decision text not null,
  rationale text,
  indicator_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  body text not null,
  category text not null default 'GENERAL',
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references auth.users(id) on delete set null,
  subject_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  target_type text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create table if not exists public.platform_settings (
  setting_key text primary key,
  setting_value jsonb not null,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

-- Enable RLS on every application table.
do $$ declare t text; begin
  foreach t in array array['profiles','user_roles','wallets','ledger_accounts','ledger_entries','fx_rates','fx_quotes','deposit_transactions','withdrawal_requests','instruments','market_candles','watchlists','watchlist_items','orders','positions','trades','ai_bots','ai_signals','ai_bot_logs','notifications','audit_logs','platform_settings'] loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- Users can read/update only their own profile; role grants are intentionally not client-writable.
drop policy if exists profiles_own_read on public.profiles;
create policy profiles_own_read on public.profiles for select to authenticated using (id = auth.uid());
drop policy if exists profiles_own_insert on public.profiles;
create policy profiles_own_insert on public.profiles for insert to authenticated with check (id = auth.uid());
drop policy if exists profiles_own_update on public.profiles;
create policy profiles_own_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
drop policy if exists roles_own_or_admin_read on public.user_roles;
create policy roles_own_or_admin_read on public.user_roles for select to authenticated using (user_id = auth.uid() or public.kavex_has_role(array['support','finance_admin','super_admin']));

-- Financial records are read-only to end users. Mutations must use a trusted server/RPC not shipped in this preview.
drop policy if exists wallets_own_read on public.wallets;
create policy wallets_own_read on public.wallets for select to authenticated using (user_id = auth.uid());
drop policy if exists ledger_accounts_own_read on public.ledger_accounts;
create policy ledger_accounts_own_read on public.ledger_accounts for select to authenticated using (owner_id = auth.uid());
drop policy if exists ledger_entries_own_read on public.ledger_entries;
create policy ledger_entries_own_read on public.ledger_entries for select to authenticated using (user_id = auth.uid());
drop policy if exists fx_quotes_own_read on public.fx_quotes;
create policy fx_quotes_own_read on public.fx_quotes for select to authenticated using (user_id = auth.uid());
drop policy if exists deposits_own_read on public.deposit_transactions;
create policy deposits_own_read on public.deposit_transactions for select to authenticated using (user_id = auth.uid());
drop policy if exists withdrawals_own_read on public.withdrawal_requests;
create policy withdrawals_own_read on public.withdrawal_requests for select to authenticated using (user_id = auth.uid());
drop policy if exists orders_own_read on public.orders;
create policy orders_own_read on public.orders for select to authenticated using (user_id = auth.uid());
drop policy if exists positions_own_read on public.positions;
create policy positions_own_read on public.positions for select to authenticated using (user_id = auth.uid());
drop policy if exists trades_own_read on public.trades;
create policy trades_own_read on public.trades for select to authenticated using (user_id = auth.uid());
drop policy if exists bots_own_read on public.ai_bots;
create policy bots_own_read on public.ai_bots for select to authenticated using (user_id = auth.uid());
drop policy if exists bot_logs_owner_read on public.ai_bot_logs;
create policy bot_logs_owner_read on public.ai_bot_logs for select to authenticated using (exists (select 1 from public.ai_bots b where b.id = ai_bot_logs.bot_id and b.user_id = auth.uid()));
drop policy if exists signals_published_or_own_read on public.ai_signals;
create policy signals_published_or_own_read on public.ai_signals for select to authenticated using (is_published or user_id = auth.uid());
drop policy if exists notifications_own_read on public.notifications;
create policy notifications_own_read on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notifications_own_update on public.notifications;
create policy notifications_own_update on public.notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists audit_own_or_admin_read on public.audit_logs;
create policy audit_own_or_admin_read on public.audit_logs for select to authenticated using (actor_user_id = auth.uid() or subject_user_id = auth.uid() or public.kavex_has_role(array['support','finance_admin','super_admin']));
drop policy if exists settings_admin_read on public.platform_settings;
create policy settings_admin_read on public.platform_settings for select to authenticated using (public.kavex_has_role(array['finance_admin','super_admin']));

-- Public reference data is queryable only when explicitly enabled; no client write policies exist.
drop policy if exists instruments_enabled_read on public.instruments;
create policy instruments_enabled_read on public.instruments for select to anon, authenticated using (is_enabled = true);
drop policy if exists candles_enabled_read on public.market_candles;
create policy candles_enabled_read on public.market_candles for select to anon, authenticated using (exists (select 1 from public.instruments i where i.id = market_candles.instrument_id and i.is_enabled = true));
drop policy if exists fx_rates_read on public.fx_rates;
create policy fx_rates_read on public.fx_rates for select to authenticated using (true);
drop policy if exists watchlists_own_read on public.watchlists;
create policy watchlists_own_read on public.watchlists for select to authenticated using (user_id = auth.uid());
drop policy if exists watchlists_own_insert on public.watchlists;
create policy watchlists_own_insert on public.watchlists for insert to authenticated with check (user_id = auth.uid());
drop policy if exists watchlists_own_update on public.watchlists;
create policy watchlists_own_update on public.watchlists for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists watchlists_own_delete on public.watchlists;
create policy watchlists_own_delete on public.watchlists for delete to authenticated using (user_id = auth.uid());
drop policy if exists watchlist_items_own_read on public.watchlist_items;
create policy watchlist_items_own_read on public.watchlist_items for select to authenticated using (exists (select 1 from public.watchlists w where w.id = watchlist_items.watchlist_id and w.user_id = auth.uid()));
drop policy if exists watchlist_items_own_insert on public.watchlist_items;
create policy watchlist_items_own_insert on public.watchlist_items for insert to authenticated with check (exists (select 1 from public.watchlists w where w.id = watchlist_items.watchlist_id and w.user_id = auth.uid()));
drop policy if exists watchlist_items_own_delete on public.watchlist_items;
create policy watchlist_items_own_delete on public.watchlist_items for delete to authenticated using (exists (select 1 from public.watchlists w where w.id = watchlist_items.watchlist_id and w.user_id = auth.uid()));

-- Explicit grants supplement RLS; no broad financial mutation grants are given.
grant select on public.profiles to authenticated;
revoke insert, update, delete on public.profiles from anon, authenticated;
grant insert (id, full_name, phone_e164, display_currency) on public.profiles to authenticated;
grant update (full_name, phone_e164, display_currency) on public.profiles to authenticated;
grant select on public.user_roles, public.wallets, public.ledger_accounts, public.ledger_entries, public.fx_quotes, public.deposit_transactions, public.withdrawal_requests, public.orders, public.positions, public.trades, public.ai_bots, public.ai_bot_logs, public.ai_signals, public.notifications, public.audit_logs, public.platform_settings to authenticated;
grant select on public.instruments, public.market_candles to anon, authenticated;
grant select on public.fx_rates to authenticated;
grant select, insert, update, delete on public.watchlists to authenticated;
grant select, insert, delete on public.watchlist_items to authenticated;
grant update on public.notifications to authenticated;
revoke insert, update, delete on public.user_roles, public.wallets, public.ledger_accounts, public.ledger_entries, public.fx_rates, public.fx_quotes, public.deposit_transactions, public.withdrawal_requests, public.instruments, public.market_candles, public.orders, public.positions, public.trades, public.ai_bots, public.ai_bot_logs, public.ai_signals, public.audit_logs, public.platform_settings from anon, authenticated;

comment on table public.wallets is 'USD wallet summary. End-user financial mutations are disabled; use trusted atomic server/RPC operations only.';
comment on table public.ledger_entries is 'Append-only double-entry financial ledger. Every transaction group must balance by currency.';
comment on table public.orders is 'Order records are read-only to clients; live execution provider is not configured.';
comment on table public.ai_bots is 'AI bot configuration and state. End-user client mutations are intentionally revoked.';
