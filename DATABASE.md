# Database

The initial migration is `supabase/migrations/20261128194500_initial_kavex_schema.sql`. It is additive and was applied only after verifying that the connected healthy Supabase project had no public tables and no prior migration history.

It creates profiles and server-maintained roles; USD wallet summary; ledger accounts and entries; FX rates/quotes; deposit and withdrawal lifecycle tables; instruments and candle history; user watchlists; orders, positions, trades; AI bots/signals/logs; notifications; audit logs; and platform settings. Financial amounts use `NUMERIC`, with nonnegative checks, idempotency keys, explicit lifecycle values, and a deferred ledger-group balance check by currency.

RLS is enabled for every application table. Users can read their own financial records, while instrument/candle reference reads require enabled instruments. Profiles only permit client insert/update of `id`, `full_name`, `phone_e164`, and `display_currency`. `user_roles` and financial tables have no user-facing write policy; privileged service operations must not be exposed until implemented as audited, authenticated, atomic server/RPC procedures.

No real balance, payment, withdrawal, or order mutation RPC is included in this prototype. The presence of database tables does not make a real-money workflow safe to enable.
