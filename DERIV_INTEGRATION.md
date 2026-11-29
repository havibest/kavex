# Deriv integration

## Customer connection flow

KAVEX sign-in remains a separate account. After signing in to KAVEX, a customer chooses **Sign in with Deriv** or **Create a Deriv account**. KAVEX opens Deriv's hosted OAuth screen in a separate popup so the KAVEX tab remains open; the sign-up action sets `prompt=registration` and the configured referral attribution. Deriv handles the customer's login or registration and consent. KAVEX never asks for a Deriv password or personal API token. An embedded Deriv password form is not part of the documented OAuth flow and is not used.

KAVEX requests only the `trade` scope. After consent, Deriv returns a one-time authorization code to the exact registered callback. The browser immediately removes the callback query string and sends the code and state to the JWT-protected `deriv-oauth` Supabase Edge Function. The function binds state to the signed-in KAVEX user, consumes it once, exchanges the code with PKCE server-side, validates the token against Deriv, and encrypts the access token using AES-GCM before storing it in the service-role-only `deriv_oauth_sessions` table. No Deriv access token is returned to or stored by the browser.

The function lists only accounts returned for that user and issues a short-lived single-use WebSocket URL after revalidating the chosen account. KAVEX streams the balance in browser memory; it does not store account balances, trade history, or Deriv market data in Supabase. The access token expires according to Deriv's `expires_in` response. Deriv does not issue a refresh token, so an expired or revoked connection requires the customer to connect again. Disconnect deletes KAVEX's encrypted credential; customers can revoke provider access in Deriv settings.

## Funding and orders

Funding is not performed inside KAVEX. Customers use Deriv's official cashier at <https://app.deriv.com/cashier> and complete any deposit, identity checks, and provider approval directly with Deriv. KAVEX does not request the `payment` scope, process deposits or withdrawals, or promise instant funding.

Trading remains customer-confirmed. KAVEX can show an account dashboard and a live proposal, but the customer must review and separately confirm each order. Automated real-money trading stays disabled. No trade or deposit is submitted as part of connection or deployment checks.

## Deriv app registration and provider settings

The active Web-based OAuth 2.0 app is **KAVEX Trader**, public client ID `355WWKasi6MfWuEfJgHZp`, **Trade** scope only, and **0% markup**. Its exact production callback is:

`https://kavex-658.pages.dev/deriv/callback`

The older `Mavex` registration is a separate PAT app and is not used for OAuth. The OAuth client ID is a public application identifier, not a customer PAT or client secret. Never paste a personal PAT or OAuth secret into KAVEX, source code, GitHub, or chat.

The following public values are stored in Cloudflare KV namespace `KAVEX_CONFIG`, JSON key `public`:

- `DERIV_OAUTH_CLIENT_ID`: `355WWKasi6MfWuEfJgHZp`.
- `DERIV_OAUTH_REDIRECT_URI`: `https://kavex-658.pages.dev/deriv/callback`.
- `DERIV_PARTNER_LINK`: `https://t.deriv.link?t=NPUW7MTWZM5D`.
- `DERIV_AFFILIATE_ID`: `25PY5XSC796V`, sent as `utm_source` on sign-up.
- `DERIV_UTM_MEDIUM`: `affiliate`.
- `DERIV_UTM_CAMPAIGN`: `kavex-trader`.

Keep these function-only secrets in Supabase Dashboard → Edge Functions → Secrets for project `lkwaxezijeqyrxkbdknr`:

- `DERIV_TOKEN_ENCRYPTION_KEY`: existing base64-encoded random 32-byte AES-GCM key. Keep private and unchanged unless a controlled rotation plan is in place; changing it makes stored ciphertext unreadable.
- `DERIV_ALLOWED_ORIGINS`: allowed KAVEX browser origins, including `https://kavex-658.pages.dev`.

No OAuth client secret or refresh token is required by Deriv's documented Authorization Code + PKCE exchange. Never add a Deriv private credential to a `VITE_` variable or Cloudflare KV.

## Public KAVEX configuration

The browser requests `/api/config` at startup. The Cloudflare Pages Function returns only allowlisted public settings from the `public` KV value: `APP_NAME`, `APP_DESCRIPTION`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and the OAuth/referral keys listed above. Update them in Cloudflare KV to change branding, the public Supabase connection, OAuth app selection, or referral attribution without rebuilding the frontend. The AES-GCM token-encryption key is never returned by this endpoint and must remain in Supabase.

## Release status

The OAuth PKCE state migration is applied in Supabase. The `deriv-oauth` function is deployed as version 3 with JWT verification enabled; its production CORS preflight returns HTTP 204 with the expected KAVEX origin. Cloudflare Pages is connected to the repository's `main` branch for automatic frontend deployments. Commit `0bb974f8960ba1c7235f68aa52c89665ddddf485` is pushed and deployed successfully. Production `/api/config` returns the public OAuth client ID and exact callback without private-key fields; the root, callback, and connection routes return HTTP 200, and reachable frontend bundles have no PAT-entry copy. A full OAuth login and account-linking round trip with a signed-in KAVEX user and Deriv virtual account has not yet been verified.

## References

- [Deriv OAuth 2.0 guide](https://developers.deriv.com/docs/intro/oauth/)
- [Deriv authentication guide](https://developers.deriv.com/docs/intro/authentication/)
- [Supabase Edge Function secrets](https://supabase.com/docs/guides/functions/secrets)
