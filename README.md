# KAVEX

KAVEX is a responsive trading-workspace prototype for Kenyan users. It combines a KES↔USD cashier journey, market discovery, a paper-trading terminal, a portfolio view, AI strategy surfaces, activity exports, account controls, and an operations preview.

## Current environment status

- **Trading:** paper-only. The interface can review and locally confirm a simulated order; no broker/exchange order is sent.
- **Market and FX data:** sample values, not a live quote service.
- **Deposits and withdrawals:** preview-only; M-Pesa and bank rails are not connected.
- **AI strategies:** sample signals and performance. Live autonomous execution is disabled.
- **Supabase:** a KAVEX Supabase project was identified and an additive, RLS-first schema was applied. The browser client remains opt-in through environment variables; no service-role key is exposed to the frontend.
- **GitHub:** connected to the private `havibest/kavex` repository; the transfer completed with the verified `main` checkpoint.
- **Cloudflare Pages:** deployed at [https://kavex-658.pages.dev](https://kavex-658.pages.dev); the landing page and 16-route manifest returned HTTP 200 on verification.

All displayed balances, market prices, rates, performance, orders, positions, and signal recommendations are illustrative. This is not a brokerage account, custodial wallet, investment recommendation, or promise of future performance.

## Run locally

Requirements: Node.js 20+ and pnpm 10.18.0.

```sh
corepack pnpm@10.18.0 install
cp .env.example .env.local
corepack pnpm@10.18.0 dev
```

Set `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY` only if you want to test Supabase Auth locally. Supabase RLS remains authoritative. Never put a service-role key in a `VITE_` variable, a browser bundle, or Git.

```sh
corepack pnpm@10.18.0 check
corepack pnpm@10.18.0 test
corepack pnpm@10.18.0 build
```

See [architecture](ARCHITECTURE.md), [database](DATABASE.md), [AI trading](AI_TRADING.md), [security](SECURITY.md), [deployment](DEPLOYMENT.md), and [testing](TESTING.md) for implementation detail.
