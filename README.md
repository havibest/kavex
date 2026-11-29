# KAVEX Trader

KAVEX Trader is a non-custodial Deriv trading interface. Deriv owns the account, balance, contract execution and cashier. KAVEX does not accept deposits, process M-Pesa, exchange KES, or hold user funds.

## Current implementation status

- **Deriv API client:** Correlated WebSocket requests, timeouts, subscriptions and cleanup, public active-symbol/tick/candle requests, account balance, proposal, buy/sell, live portfolio, open-contract stream and closed-contract profit table are implemented.
- **Markets:** The workspace requests Deriv's public symbols, recent candles and live ticks. If Deriv or the user's network is unavailable, it reports the connection state instead of substituting sample prices.
- **Manual orders:** The trade ticket requests a current Deriv price proposal, displays the stake at risk and payout, and requires a separate order confirmation. Real-account orders require typing `BUY` and a second confirmation dialog. No order is sent by tests or during implementation.
- **Account views:** The dashboard and portfolio/history screens are wired to live Deriv session responses. Account and market API data are displayed transiently and not saved to KAVEX tables.
- **Deriv connection:** KAVEX opens Deriv-hosted OAuth login or registration in a separate popup so the KAVEX tab stays open. The flow uses Authorization Code + PKCE. A Supabase Edge Function exchanges the one-time code, encrypts the expiring access token, and issues single-use account WebSocket sessions. KAVEX never asks for a Deriv password or personal API token. `1089` is only the legacy public-feed fallback.
- **Cashier:** KAVEX links to Deriv's official cashier. Optional KES arithmetic uses a rate entered by the user and is not an FX quote or conversion.
- **AI:** Unattended AI execution is disabled. Browser-entered thresholds are not persisted or server-enforced; no live bot, KES wallet ledger, or sample signal/backtest is presented as real.
- **Release:** The sign-in/sign-up and role-gated admin frontend are deployed to `https://kavex-658.pages.dev`; `/`, `/sign-in`, `/sign-up`, and `/admin` routes were checked, and the rendered sign-up form was visually inspected without creating an account. Supabase signup was not submitted in testing. Deriv OAuth app registration, function settings, database migration, and end-to-end connected-account checks remain outstanding, so live account linking and trading are not production-verified.

The requested zero-cost platform target uses static Cloudflare Pages and Supabase Free, subject to provider quotas and terms. Deriv product fees, trading losses, jurisdictional rules and any required compliance work are outside that hosting target.

Nothing in KAVEX is financial advice or a promise of returns. Deriv contracts can lose the full stake; always inspect provider terms and each current proposal.

## Sign-up and administration

KAVEX sign-up collects full name, email, phone number in E.164 format, password and password confirmation. Supabase Auth stores the submitted name/phone as user metadata; a database trigger creates the profile and ordinary `user` role. A second trigger marks the profile active only after Supabase records email confirmation. No client-side role assignment is allowed.

The authenticated `/admin` portal lists up to 100 accounts through a server-side role-checked RPC. Only an existing `super_admin` can grant or revoke `support`, `finance_admin` or `super_admin` roles; targets must have verified email, changes are audited, and the last super-admin cannot be removed. The project has no initial super-admin until the owner identifies a registered, verified account.

The admin portal does not show Deriv-held balances: KAVEX has no consented administrator balance endpoint, and the legacy KAVEX wallet table is not a live broker ledger. Supabase email confirmation is currently required; the portal reports that state read-only because a live global Auth toggle needs a protected project-management credential and cannot be implemented as a browser/database flag.

## Run locally

Requirements: Node.js 20+ and pnpm 10.18.0.

```sh
corepack pnpm@10.18.0 install
cp .env.example .env.local
corepack pnpm@10.18.0 dev
```

Browser code loads branding, public Supabase configuration, Deriv OAuth client ID/callback, and partner attribution from Cloudflare KV at runtime. Only the token-encryption key and allowed-origin list stay in Supabase function secrets (see `.env.example` and `DEPLOYMENT.md`).

See [Deriv setup](DERIV_INTEGRATION.md) for the OAuth app requirements, callback, server settings, and function deployment details.

```sh
corepack pnpm@10.18.0 check
corepack pnpm@10.18.0 lint
corepack pnpm@10.18.0 test
corepack pnpm@10.18.0 build
```

See [architecture](ARCHITECTURE.md), [database](DATABASE.md), [AI trading](AI_TRADING.md), [security](SECURITY.md), [deployment](DEPLOYMENT.md), and [testing](TESTING.md) for details.
