# Deriv integration

## How connecting works (no redirect)

1. The user creates an **API token** in their own Deriv account (Settings → API token, scopes **Read** + **Trade** only).
2. They paste it on KAVEX's **Connect Deriv** page. The browser sends it once, over HTTPS, to the `deriv-oauth` Supabase Edge Function (JWT verification on). The input is cleared immediately; the token is never stored in the browser.
3. The function calls `GET https://api.derivws.com/trading/v1/options/accounts` with `Authorization: Bearer <token>` and the required `Deriv-App-ID` header, encrypts the token with AES-GCM (`DERIV_TOKEN_ENCRYPTION_KEY`) and stores it in `deriv_oauth_sessions` (service-role only, 90 days).
4. The page lists the accounts and auto-connects when the choice is obvious (one usable account, or exactly one demo account). Per account, the function calls `POST /trading/v1/options/accounts/{id}/otp` and returns a single-use `wss://` URL; the browser opens it. No long-lived token reaches the browser.
5. After a refresh the account list is restored from the stored token (`accounts` action). **Disconnect** deletes the stored token.

The function name and table name still say "oauth" only because they are already deployed/migrated; they now serve API-token connections. The old `/deriv/callback` route redirects to `/connect-deriv`.

Demo accounts from Deriv's new API look like `DOT9000…` with `account_type: "demo"`; KAVEX uses `account_type` (not the ID prefix) to label accounts VIRTUAL or REAL. Unknown type is treated as REAL, which requires typing `BUY` to place an order.

## One-time setup

```bash
# 1. Secrets (values never go in git or VITE_ variables)
supabase secrets set DERIV_APP_ID=<app id registered at developers.deriv.com> \
  DERIV_TOKEN_ENCRYPTION_KEY="$(openssl rand -base64 32)" \
  DERIV_ALLOWED_ORIGINS=https://kavex-658.pages.dev,http://localhost:5173 \
  --project-ref lkwaxezijeqyrxkbdknr

# 2. Deploy the function (JWT verification stays ON)
supabase functions deploy deriv-oauth --project-ref lkwaxezijeqyrxkbdknr

# 3. Frontend (Cloudflare Pages direct upload)
pnpm install && pnpm build
npx wrangler pages deploy dist --project-name=kavex --branch=main
```

`DERIV_APP_ID` must be an App ID of type **PAT** (or any app Deriv accepts for PAT calls). Without it Deriv answers `401 Deriv-App-ID header is required for PAT tokens`. The connect page shows Deriv's message if that happens.

Build-time variables (public): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, optional `VITE_DERIV_APP_ID` (legacy public feed fallback, default 1089).

## Safeguards (unchanged)

Manual orders only: fresh proposal → review → separate confirmation; real accounts also require typing `BUY`. Automated trading stays disabled. Deriv API content is held in browser memory only, not written to Supabase. KAVEX does not handle deposits or withdrawals.

## References

- https://developers.deriv.com/docs/intro/authentication/
- https://developers.deriv.com/llms/authentication.md
- https://developers.deriv.com/llms/get-accounts.md
