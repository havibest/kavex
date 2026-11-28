# Architecture

## Runtime

The current product is a Vite + React 18 + TypeScript SPA with route-based public and workspace views. `src/app/` owns navigation and notices; `src/pages/` owns product surfaces; `src/components/` contains reusable UI and chart primitives; `src/lib/` holds domain fixtures and optional browser-safe Supabase setup. All sample datasets in `src/lib/data.ts` are explicitly illustrative.

## Integrations

The client only initializes Supabase when both public `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` exist. Supabase Auth and RLS are the client trust boundary. Privileged keys and future payment, FX, market-data, AI, and execution credentials belong in trusted server/Edge Function environments only. Provider adapters must expose a connection/readiness state and fail closed when not configured.

## Financial flow separation

The planned real deposit flow is: authenticated user → server-priced expiring FX quote → idempotent payment intent → verified provider callback → atomic ledger/wallet operation → user-visible settled status. Withdrawals reserve funds before payout and release that reservation if payout fails. Order entry validates instrument, venue status, server price, account status, risk bounds, balances, fees, and idempotency on the server before atomic position/ledger updates. These execution adapters and RPCs are intentionally not live in this release.

## Supabase

The initial SQL migration adds owned-account data tables, constraints, ledger balancing, role checks, and RLS. Client write privileges are intentionally withheld from all financial tables and user roles. `profiles` client updates are limited to profile-safe columns. This schema is a foundation, not evidence that custodial operations, compliance, or broker integrations are production ready.
