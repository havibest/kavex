# Deriv integration setup

## Current architecture

KAVEX Trader uses Deriv's current OAuth 2.0 Authorization Code flow with PKCE. The user signs in on Deriv; the browser validates OAuth `state` and submits the one-time code and verifier to the authenticated `deriv-oauth` Supabase Edge Function. That function exchanges the code server-side, encrypts the OAuth token using AES-GCM, and stores it in `public.deriv_oauth_sessions`, which is inaccessible to browser roles. For each requested account session, the function fetches the authorized account list from Deriv and checks the selected ID without persisting account identifiers, then requests a short-lived single-use WebSocket OTP URL. The browser opens that URL but never receives the OAuth access token.

Deriv's currently documented Options API uses `wss://api.derivws.com/trading/v1/options/ws/public` for public data and account-scoped `/trading/v1/options/accounts/{accountId}/otp` URLs for authenticated demo/real WebSockets. This differs from the requested older `wss://ws.derivws.com/websockets/v3` endpoint and direct `authorize` request. The Markets panel tries the current public endpoint first and falls back to the v3 URL from `src/lib/deriv.ts`, with `VITE_DERIV_APP_ID` defaulting to `1089`. OAuth accounts use the current REST/OTP flow; legacy token authorization remains a low-level client option.

The visible connection screen lets a signed-in KAVEX user complete OAuth, list authorized Deriv accounts, select an account, and establish an authenticated WebSocket that reads its balance. The project must still complete the user-provided OAuth registration and secret configuration below before this flow can succeed. KAVEX never receives the user's Deriv password and does not custody or settle their money.

## Required owner configuration

1. Register an OAuth 2.0 app in Deriv's developer/account dashboard. Add the exact callback URL `https://<your-KAVEX-host>/deriv/callback`, and choose the `trade` scope only if account trading is required. The registered OAuth client ID is not the legacy app ID `1089`.
2. Set the public frontend build variable `VITE_DERIV_OAUTH_CLIENT_ID` to that client ID, along with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. `VITE_DERIV_APP_ID=1089` remains a legacy/testing default and does not establish OAuth registration.
3. Configure these as **Supabase Edge Function secrets**, never in `VITE_` variables or committed files: `DERIV_OAUTH_CLIENT_ID`, `DERIV_OAUTH_CLIENT_SECRET`, `DERIV_OAUTH_REDIRECT_URI` (the exact same callback), `DERIV_TOKEN_ENCRYPTION_KEY` (base64-encoded 32 random bytes), and `DERIV_ALLOWED_ORIGINS` (exact comma-separated site origins).
4. Deploy `supabase/functions/deriv-oauth` with JWT verification on. A valid KAVEX account and live Deriv OAuth client are required. Supabase email/password auth must be enabled and the user's email verification/settings must allow sign-in.
5. In Deriv's dashboard, add the deployed site URL as an allowed OAuth redirect. A localhost callback may be added for local development, but it must match exactly.

OAuth access tokens expire and Deriv does not issue refresh tokens; the user must reconnect after expiry. An OTP URL is short-lived (120 seconds) and one-use. KAVEX must request a fresh URL for each new account WebSocket session.

## Deriv API terms and data retention

Deriv's API User Terms say API-derived content may not be stored and may be cached only for up to 24 hours. KAVEX therefore does not persist Deriv ticks, candles, balances, account identifiers, positions/contracts, API-derived signals, or backtest outputs in Supabase. Those values should remain in browser memory and be cleared when the session ends. Supabase stores only user-authored bot configurations and encrypted OAuth tokens; the latter are authentication credentials, protected by the server-only encryption key. If Deriv clarifies or changes this restriction, revisit the policy before adding persistence.

The Deriv cashier is an external Deriv page. Deposits, withdrawals, card/M-Pesa/P2P options, conversion rates and fees depend on the user's account, jurisdiction, and Deriv availability. KAVEX does not initiate KES payments or promise a KES payout. Deriv products may involve spreads, fees or loss; “free API” does not mean free trading or guaranteed market access.

## Trade safety

The app does not place a trade as part of setup, build, tests, or deployment. The UI must show the selected account and a fresh proposal before submitting `buy`; every real-account order needs an explicit per-order confirmation. A kill switch stops KAVEX's own strategy loop and subscriptions but cannot reverse a contract already submitted to Deriv. The current implementation exposes low-level proposal/buy/sell methods; do not enable automated real-account execution until independent risk-control and security review is complete.

## Official references

- [Deriv API Overview](https://developers.deriv.com/docs/intro/api-overview/)
- [Deriv OAuth 2.0 guide](https://developers.deriv.com/docs/intro/oauth/)
- [Deriv authentication methods](https://developers.deriv.com/docs/intro/authentication/)
- [Deriv WebSocket OTP setup](https://developers.deriv.com/docs/options/websocket/)
- [Deriv demo WebSocket endpoint](https://developers.deriv.com/docs/options/ws-demo/)
- [Deriv API User Terms](https://deriv.com/terms-and-conditions/api-users)
