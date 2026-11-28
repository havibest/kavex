# Deployment

## Existing Cloudflare Pages site

KAVEX Trader is live at [https://kavex-658.pages.dev](https://kavex-658.pages.dev). The current production branch is `main`; the static frontend was deployed directly to the existing Cloudflare Pages project with the public Supabase project URL and publishable key. The GitHub repository has not been deployed to Cloudflare Pages as part of this change.

The deployed frontend uses the KAVEX Trader brand and Supabase email/password authentication. Email sign-up is enabled and email confirmation remains required. Supabase auth URLs are allowlisted for the Pages hostname. The private account-link function is still absent, so Deriv OAuth, private account data and live order workflows are not operational or verified.

## Deriv integration configuration

Static frontend builds may use `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DERIV_OAUTH_CLIENT_ID`, and optionally `VITE_DERIV_APP_ID=1089` (legacy/testing endpoint only). These are build-time values; never put a client secret, service-role key, or token-encryption key in a `VITE_` variable.

To enable account linking, deploy `supabase/functions/deriv-oauth` with JWT verification enabled and configure `DERIV_OAUTH_CLIENT_ID`, `DERIV_OAUTH_CLIENT_SECRET`, exact `DERIV_OAUTH_REDIRECT_URI`, a base64-encoded 32-byte `DERIV_TOKEN_ENCRYPTION_KEY`, and exact allowed HTTPS origins as Supabase Edge Function secrets. The public frontend OAuth client ID and redirect URI must exactly match the Deriv registration. Supply secret values only through the provider's secure secret-entry interface, never chat, source control, or a build log. These prerequisites remain absent for the OAuth function; only the public frontend has been deployed.

No paid services are introduced by this source change. The intended ongoing platform cost is $0/month using Cloudflare Pages static hosting and Supabase Free, subject to current quotas, terms, and account limits. Deriv trades can lose money and can incur trading costs; that is separate from the platform hosting price.

Cloudflare Pages documents that static asset requests are free and unlimited when they do not invoke Pages Functions. This site is static and has no Pages Functions. The Free plan limits include 500 builds per month, one concurrent build, 20,000 files per site, and 25 MiB per individual file. See [Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/) and [Pages limits](https://developers.cloudflare.com/pages/platform/limits/). The current site is below the file limits, and static hosting can remain at $0 under those terms and usage. This does not guarantee that other account products, provider integrations, or future services will remain free.

## GitHub

The project is connected to the private [havibest/kavex repository](https://github.com/havibest/kavex). Its `main` branch was verified against checkpoint `2eb87895cae66d97dbf3fd744ea6177e5b4a5de2` during the completed repository transfer.

The Cloudflare Actions workflow is preserved as `deployment/cloudflare-pages.workflow.yml`. It is outside `.github/workflows/` because the authorized GitHub App rejected writes to workflow files without the `workflows` permission. It will not run automatically in its current location. To activate later, the GitHub connection needs that permission; then move it into `.github/workflows/cloudflare-pages.yml` and configure narrowly scoped Cloudflare repository secrets and variables. The site remains deployed independently at the current Pages URL. The Pages project has no GitHub source/build integration configured, so a Git push alone does not trigger a deployment; future releases require a new Cloudflare Pages direct upload. For any Supabase-enabled frontend, use only the project URL and public publishable key as build inputs; never add a service-role key to a browser build.

## Production-readiness boundary

Zero-cost static hosting does not make a live financial platform free or production-ready. KAVEX is not a live brokerage, investment service, or custodial wallet. Before any real-money release, the project needs lawful broker/custodian and market-data providers, verified execution and payment callbacks, properly secured atomic server-side ledger operations, identity and financial-crime controls, independent reconciliation, operational monitoring and incident response, and qualified legal/compliance review. The user-confirmed Deriv order ticket exists only in source; it has not been deployed or end-to-end verified. Automated trading and KAVEX payment processing are not enabled. Provider, regulatory, payments, and operational costs may apply.
