# Deployment and configuration

KAVEX is hosted in the Cloudflare Pages project `kavex` at `https://kavex-658.pages.dev`. The project is connected to `havibest/kavex`; production deployments are enabled from `main` and preview deployments are disabled. Cloudflare Pages builds and deploys the frontend when code is pushed to `main`. The Cloudflare build command runs lint, typecheck, tests, and the production build before deployment. A separate GitHub Actions workflow was not committed because the current repository credential lacks GitHub's `workflows` permission.

The OAuth implementation was committed and pushed to `origin/main` as `0bb974f8960ba1c7235f68aa52c89665ddddf485`; its Cloudflare production deployment completed successfully. Production `/api/config` returns the configured public OAuth client ID and exact callback without private-key fields. The root, `/deriv/callback`, and `/connect-deriv` routes return HTTP 200. Reachable JavaScript bundles contain the Deriv sign-in/sign-up labels and no prior PAT-entry copy.

## Public settings that do not require a frontend rebuild

The frontend loads `/api/config` at startup. The Pages Function at `functions/api/config.ts` reads the `public` value from Cloudflare KV through the `KAVEX_CONFIG` binding. Store one JSON object at key `public` with these browser-safe keys: `APP_NAME`, `APP_DESCRIPTION`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `DERIV_OAUTH_CLIENT_ID`, `DERIV_OAUTH_REDIRECT_URI`, `DERIV_PARTNER_LINK`, `DERIV_AFFILIATE_ID`, `DERIV_UTM_MEDIUM`, and `DERIV_UTM_CAMPAIGN`. Updating the object changes branding, public Supabase configuration, OAuth app selection/callback, and referral attribution without a frontend rebuild. The Supabase key here must be the publishable/anon key only; never place a service-role key or token-encryption key in this object.

The active Deriv OAuth app is **KAVEX Trader**, public client ID `355WWKasi6MfWuEfJgHZp`, Trade scope only, 0% markup, and exact callback `https://kavex-658.pages.dev/deriv/callback`. Cloudflare KV key `public` already contains this client ID and callback. The supplied referral settings are `DERIV_PARTNER_LINK=https://t.deriv.link?t=NPUW7MTWZM5D`, `DERIV_AFFILIATE_ID=25PY5XSC796V`, `DERIV_UTM_MEDIUM=affiliate`, and `DERIV_UTM_CAMPAIGN=kavex-trader`; the function applies these only to sign-up.

The production `KAVEX_CONFIG` KV binding is already configured. Updating the `public` KV value is independent of frontend build/deployment.

## Supabase Edge Function configuration

Function-only secrets belong in Supabase Dashboard → Edge Functions → Secrets for project `lkwaxezijeqyrxkbdknr`:

- `DERIV_TOKEN_ENCRYPTION_KEY`: a base64-encoded random 32-byte AES-GCM key. The existing secret was left unchanged because its value cannot be retrieved from the dashboard and rotating it would make existing encrypted data unreadable.
- `DERIV_ALLOWED_ORIGINS`: the allowed browser origins, including `https://kavex-658.pages.dev`. A production CORS preflight now returns HTTP 204 with the expected KAVEX origin.

Supabase supplies its project URL and API keys to Edge Functions by default. Do not copy Supabase service-role/secret keys into Cloudflare KV, the frontend, or GitHub build settings. The legacy `DERIV_APP_ID` is not used for this OAuth flow. The deployed `deriv-oauth` function is version 3 with JWT verification enabled. The current preflight behavior is verified; a complete OAuth round trip still requires a signed-in KAVEX test user and should be tested only with a Deriv virtual account.

The function reads the OAuth client ID and callback from the allowlisted `/api/config` response for the validated KAVEX origin. Do not put those public OAuth settings in Supabase secrets.

## Database migration

The additive migration `supabase/migrations/20261129115000_deriv_oauth_pkce_state.sql` is applied to production as migration `deriv_oauth_pkce_state` (version `20261129104458`). It adds credential-type separation and a short-lived server-only state/PKCE-verifier table.

## Deployment automation and remaining limitations

Cloudflare Git integration handles automatic frontend builds and production deployments from `main`; no Wrangler deployment action or Cloudflare API secret is needed in GitHub Actions.

Supabase Edge Function updates are currently deployed separately through the authorized Supabase deployment tool. Automatic Supabase function deployment on Git pushes is not configured: repository Actions settings access returned 403, and no `SUPABASE_ACCESS_TOKEN` is available in the current environment. Do not claim end-to-end automatic deployment of backend function changes until an appropriately scoped deployment credential can be stored in GitHub Actions and a successful workflow run proves it. Never put secrets in source code or chat.

## Release checks and safety boundary

Production HTTP and bundle checks confirmed the public OAuth settings, PAT-free connection UI, and callback route. The authenticated OAuth popup/callback and account-list round trip still requires a signed-in KAVEX test user and should use a Deriv virtual account only. Do not test real-money funding or orders. The application requires a fresh proposal and separate customer confirmation for each order; unattended trading remains disabled. Funding stays in Deriv's official cashier.

KAVEX is not verified as production-ready for real-money trading. It still needs independent execution/reconciliation checks, operational monitoring and incident response, applicable identity and financial-crime controls, and qualified legal/compliance review. Cloudflare Pages and Supabase quotas and terms apply; no-cost hosting is not guaranteed.
