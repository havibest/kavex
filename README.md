# KAVEX Trader

KAVEX Trader is a Kenyan-focused trading workspace integrating with the official Deriv API. It is non-custodial: users link their own Deriv accounts, and KAVEX does not receive deposits, execute KES transfers, or hold customer funds.

## Implementation status (not a launch claim)

- **Deriv API client:** typed WebSocket requests, correlation IDs, timeouts, subscriptions, unsubscribe/forget, market data, balance, proposals, buy/sell, and open-contract wrappers are implemented. `VITE_DERIV_APP_ID` defaults to `1089` for the legacy v3 helper; this is not an OAuth client registration.
- **Markets:** the Markets screen now requests Deriv active symbols, candle history, and selected-symbol live ticks over the public WebSocket. If the provider/network is unavailable, the panel reports that; a separate sample-instrument table remains explicitly illustrative.
- **Account linking:** PKCE callback/state checks, account selection, server-side OAuth code exchange, AES-GCM token encryption, and account-scoped short-lived WebSocket OTP flow are implemented in source. It is **not ready to connect** until the owner registers a Deriv OAuth app and configures the exact redirect and server secrets. The Supabase Edge Function has not been deployed.
- **Account UI:** after setup, the account screen is designed to display Virtual/Real account type and the connected Deriv balance. Other dashboard, portfolio, cashier, AI, and trade-terminal cards remain sample or paper-only. No live order ticket or automated AI executor is enabled.
- **Supabase:** additive RLS migration applied to the connected Free project; encrypted OAuth credentials are service-role-only and bot preferences are owner-scoped. API-derived Deriv ticks, balances, positions, signals, and backtest output are not persisted.
- **Cashier:** directs users to Deriv's official cashier; KAVEX does not process M-Pesa, promise FX rates, or make withdrawals.
- **Hosting target:** static Cloudflare Pages + Supabase Free is the intended $0/month baseline, subject to current provider limits and account terms. Trading, payment rails, legal/compliance, and support costs are not covered by this hosting estimate.
- **Release:** these working-tree changes have not been deployed. Do not treat the previously hosted demo as containing this integration.

Nothing in KAVEX is financial advice or a promise of returns. Deriv trading can result in losses and may involve fees or jurisdiction-specific restrictions.

## Run locally

Requirements: Node.js 20+ and pnpm 10.18.0.

```sh
corepack pnpm@10.18.0 install
cp .env.example .env.local
corepack pnpm@10.18.0 dev
```

For KAVEX authentication, set `VITE_SUPABASE_URL` and the public `VITE_SUPABASE_ANON_KEY`. Live Deriv OAuth additionally needs a registered `VITE_DERIV_OAUTH_CLIENT_ID` and configured Edge Function secrets; see [Deriv setup](DERIV_INTEGRATION.md). Never put a service-role key, Deriv client secret, or token-encryption key in a `VITE_` variable, browser bundle, or Git.

```sh
corepack pnpm@10.18.0 check
corepack pnpm@10.18.0 lint
corepack pnpm@10.18.0 test
corepack pnpm@10.18.0 build
```

See [architecture](ARCHITECTURE.md), [database](DATABASE.md), [AI trading](AI_TRADING.md), [security](SECURITY.md), [deployment](DEPLOYMENT.md), and [testing](TESTING.md) for implementation detail.
