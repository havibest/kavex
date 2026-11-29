# Deriv integration setup

## Current architecture

KAVEX Trader uses Deriv OAuth 2.0 Authorization Code flow with PKCE. The browser validates OAuth `state` and sends the one-time authorization code and verifier to the authenticated `deriv-oauth` Supabase Edge Function. The function exchanges the code, encrypts the OAuth token with AES-GCM, lists authorized accounts and issues a short-lived account-scoped WebSocket OTP. The browser connects to that WebSocket; it does not receive the long-lived OAuth token.

Deriv's current Options API uses `wss://api.derivws.com/trading/v1/options/ws/public` for public data and the single-use URL returned by the account OTP endpoint for private account data. The public UI retrieves live market information. On an authenticated connection, KAVEX can request a balance, live proposal, manually confirmed buy/sell, open portfolio, streamed open-contract status and recent `profit_table` results. Those API responses are kept in memory and are not written to Supabase.

The user most recently supplied OAuth client ID **`01a223ec-5a29-7a08-b29d-2960fdb99291`**. KAVEX now uses it as `VITE_DERIV_OAUTH_CLIENT_ID` and the server-side `DERIV_OAUTH_CLIENT_ID` setting. Confirm that this client ID is enabled in the Deriv application dashboard and that its redirect allowlist matches the callback below; KAVEX cannot verify provider-side registration from the client ID alone. Do not put it in `VITE_DERIV_APP_ID`: that separate legacy v3 public WebSocket fallback remains `1089`. Current OAuth account WebSockets use OTP URLs instead of `?app_id=`.

## Required owner configuration

1. Use the exact production callback for the domain that hosts the build. The current Cloudflare Pages hostname is `https://kavex-658.pages.dev`; register `https://kavex-658.pages.dev/deriv/callback` in the Deriv app's redirect allowlist. If you use a custom domain, register that exact origin and callback instead. No trailing slash or path variation is interchangeable.
2. Ensure the Deriv OAuth app has the `trade` scope selected. The user's consent grant and the app's registered maximum scopes must include it.
3. Build the frontend with `VITE_DERIV_OAUTH_CLIENT_ID=01a223ec-5a29-7a08-b29d-2960fdb99291`, `VITE_SUPABASE_URL`, and the public Supabase publishable/anon key. `VITE_DERIV_APP_ID=1089` is only the legacy public feed fallback.
4. In Supabase project `Kavex` (`lkwaxezijeqyrxkbdknr`), configure the Edge Function secrets through Supabase's secure secret-management interface. Required application secrets are `DERIV_OAUTH_CLIENT_ID` (the supplied public ID above), `DERIV_OAUTH_CLIENT_SECRET` (from the Deriv app dashboard), `DERIV_OAUTH_REDIRECT_URI` (the exact callback from step 1), `DERIV_TOKEN_ENCRYPTION_KEY` (base64-encoded 32 random bytes), and `DERIV_ALLOWED_ORIGINS` (exact comma-separated HTTPS origins plus local development only if needed). The Supabase runtime also needs its project URL, anon key and service-role key through Supabase's function environment; never expose the service-role key to the browser.
5. Deploy `supabase/functions/deriv-oauth` with JWT verification enabled, then verify its status and test OAuth using a virtual USD account first. Do not set `verify_jwt=false`.
6. The current static Cloudflare deployment was built with the public Supabase project URL and publishable key and the latest supplied Deriv OAuth client ID. The Pages project is not connected to GitHub and has no build environment variables; repeat these public build inputs for direct-upload releases. Never add server secrets to browser build variables.

The repository contains the function source, but there is no deployed Edge Function in the connected Supabase project. The Deriv client secret and encryption key are not configured. OAuth/account connection is therefore not operational. The public frontend is deployed at `https://kavex-658.pages.dev`; do not treat private account or order controls as production-ready until setup and a read-only virtual-account check succeed.

OAuth access tokens expire and Deriv does not issue refresh tokens; the user reconnects after expiry. An OTP URL is short-lived and one-use. KAVEX requests a fresh URL for each account WebSocket session.

## Current order and automation safeguards

Manual orders are user-initiated: obtain a fresh proposal, show the selected account and the stake at risk, then require a separate confirmation. A real account also requires typing `BUY`. Tests use a deterministic fake WebSocket and never call a real account. Do not use the trade ticket on a real account before the deploy and end-to-end virtual-account checks are complete.

The ticket's max-stake check and daily-loss display are browser-only. They are not persisted, cannot be enforced against other Deriv clients, and are not server-side loss controls. The app does not implement an always-on bot worker, reliable stop-loss/take-profit guard, or live kill switch. Automated trading must stay disabled until server-enforced risk limits and independent operational/security review exist. A sell request may not be available or favorable, and cannot undo a submitted contract.

## Deriv API terms and data retention

KAVEX does not persist Deriv ticks, candles, balances, account IDs, contracts, API-derived signals or backtest output to Supabase. User-authored configuration can be stored separately under RLS. Encrypted OAuth token persistence is credential handling, not market/account analytics; the token table is restricted to the Edge Function's service role. Revisit this policy only after Deriv confirms any different retention rights.

The Deriv cashier is an external Deriv page. Deposit/withdrawal methods, FX rates, fees and availability depend on the user's Deriv account and location. KAVEX does not initiate KES payments or promise a KES payout. Free market-data/API access does not mean trading is free or unrestricted.

## Official references

- [Deriv OAuth 2.0 guide](https://developers.deriv.com/docs/intro/oauth/)
- [Deriv authentication methods](https://developers.deriv.com/docs/intro/authentication/)
- [Deriv complete workflows](https://developers.deriv.com/docs/workflows/)
- [Deriv WebSocket portfolio](https://developers.deriv.com/docs/account/portfolio/)
- [Deriv profit table](https://developers.deriv.com/docs/account/profit-table/)
- [Deriv price proposal](https://developers.deriv.com/docs/trading/proposal/)
- [Deriv buy contract](https://developers.deriv.com/docs/trading/buy/)
- [Deriv open-contract status](https://developers.deriv.com/docs/trading/proposal-open-contract/)
- [Deriv API User Terms](https://deriv.com/terms-and-conditions/api-users)
