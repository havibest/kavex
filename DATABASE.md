# Database

The initial migration is `supabase/migrations/20261128194500_initial_kavex_schema.sql`. It is additive and was applied after verifying that the connected healthy Supabase project had no public tables and no prior migration history. The additional migration `20261128234500_deriv_oauth_and_bot_configs.sql` is also applied to the connected Supabase Free project.

It creates profiles and server-maintained roles; USD wallet summary; ledger accounts and entries; FX rates/quotes; deposit and withdrawal lifecycle tables; instruments and candle history; user watchlists; orders, positions, trades; AI bots/signals/logs; notifications; audit logs; and platform settings. Financial amounts use `NUMERIC`, with nonnegative checks, idempotency keys, explicit lifecycle values, and a deferred ledger-group balance check by currency.

RLS is enabled for every application table. Users can read their own financial records, while instrument/candle reference reads require enabled instruments. Profiles only permit client insert/update of `id`, `full_name`, `phone_e164`, and `display_currency`. `user_roles` and financial tables have no user-facing write policy; privileged service operations must not be exposed until implemented as audited, authenticated, atomic server/RPC procedures.

The Deriv addition creates `deriv_oauth_sessions`, where an Edge Function may store an encrypted OAuth token and IV for the authenticated KAVEX user. Browser roles have no table grants; service-role access is confined to the JWT-verifying Edge Function. Bot preferences live in `ai_bot_configs`, with owner-specific RLS for CRUD. A bot configuration is user-authored intent, not permission to execute an order.

Deriv's API User Terms restrict API-originated content retention. Do **not** persist ticks, candles, balances, account values, positions/contracts, API-derived signals, or backtest results. Hold any live response and analysis in client memory and discard it at session end. The UI's sample-only signal/backtest records are not live Deriv data.

No real balance, payment, withdrawal, or order mutation RPC is included. The OAuth Edge Function source has not been deployed, and the live account-link flow is not configured until owner-provided Deriv OAuth settings are installed securely. The presence of database tables does not make a real-money workflow safe to enable.
