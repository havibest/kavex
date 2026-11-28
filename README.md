# KAVEX Trader

KAVEX Trader is a non-custodial Deriv trading interface. Deriv owns the account, balance, contract execution and cashier. KAVEX does not accept deposits, process M-Pesa, exchange KES, or hold user funds.

## Current implementation status

- **Deriv API client:** Correlated WebSocket requests, timeouts, subscriptions and cleanup, public active-symbol/tick/candle requests, account balance, proposal, buy/sell, live portfolio, open-contract stream and closed-contract profit table are implemented.
- **Markets:** The workspace requests Deriv's public symbols, recent candles and live ticks. If Deriv or the user's network is unavailable, it reports the connection state instead of substituting sample prices.
- **Manual orders:** The trade ticket requests a current Deriv price proposal, displays the stake at risk and payout, and requires a separate order confirmation. Real-account orders require typing `BUY` and a second confirmation dialog. No order is sent by tests or during implementation.
- **Account views:** The dashboard and portfolio/history screens are wired to live Deriv session responses. Account and market API data are displayed transiently and not saved to KAVEX tables.
- **OAuth:** The user-provided registered Deriv App ID for "Mavex" (`355CG3fKCk7vaSKzCyrvC`) is used as the OAuth `client_id`. The unrelated `1089` value is retained only as the legacy v3 public-feed fallback. The PKCE flow and encrypted-token Supabase Edge Function exist in source, but OAuth is not operational until the function, exact redirect and confidential settings are configured.
- **Cashier:** KAVEX links to Deriv's official cashier. Optional KES arithmetic uses a rate entered by the user and is not an FX quote or conversion.
- **AI:** Unattended AI execution is disabled. Browser-entered thresholds are not persisted or server-enforced; no live bot, KES wallet ledger, or sample signal/backtest is presented as real.
- **Release:** The current integration source has not been deployed to the existing Cloudflare Pages site. Supabase OAuth function secrets/callback and end-to-end connected-account checks remain outstanding. The project is not yet production-ready.

The requested zero-cost platform target uses static Cloudflare Pages and Supabase Free, subject to provider quotas and terms. Deriv product fees, trading losses, jurisdictional rules and any required compliance work are outside that hosting target.

Nothing in KAVEX is financial advice or a promise of returns. Deriv contracts can lose the full stake; always inspect provider terms and each current proposal.

## Run locally

Requirements: Node.js 20+ and pnpm 10.18.0.

```sh
corepack pnpm@10.18.0 install
cp .env.example .env.local
corepack pnpm@10.18.0 dev
```

`VITE_DERIV_OAUTH_CLIENT_ID` is prefilled with the registered public App ID from the user's Deriv registration. Set `VITE_SUPABASE_URL` and the browser-safe Supabase publishable/anon key for KAVEX sign-in. `VITE_DERIV_APP_ID=1089` only configures the legacy public WebSocket fallback. Never put a Supabase service-role key, Deriv client secret or token-encryption key in a `VITE_` variable, browser bundle or Git.

See [Deriv setup](DERIV_INTEGRATION.md) before configuring the OAuth callback and Edge Function. The server function requires JWT verification and server-only secrets.

```sh
corepack pnpm@10.18.0 check
corepack pnpm@10.18.0 lint
corepack pnpm@10.18.0 test
corepack pnpm@10.18.0 build
```

See [architecture](ARCHITECTURE.md), [database](DATABASE.md), [AI trading](AI_TRADING.md), [security](SECURITY.md), [deployment](DEPLOYMENT.md), and [testing](TESTING.md) for details.
