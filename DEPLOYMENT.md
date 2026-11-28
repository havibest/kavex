# Deployment

## Current live demo

KAVEX is deployed at [https://kavex-658.pages.dev](https://kavex-658.pages.dev). The production hostname, landing page, logo, and `/manus-routes.json` were checked and returned HTTP 200. This is a static demo site; its trading, quotes, AI signals, portfolio data, deposits, and withdrawals are illustrative or simulated.

Cloudflare Pages documents that static asset requests are free and unlimited when they do not invoke Pages Functions. This site is static and has no Pages Functions. The Free plan limits include 500 builds per month, one concurrent build, 20,000 files per site, and 25 MiB per individual file. See [Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/) and [Pages limits](https://developers.cloudflare.com/pages/platform/limits/). The current site is below the file limits, and static hosting can remain at $0 under those terms and usage. This does not guarantee that other account products, provider integrations, or future services will remain free.

## GitHub

The project is connected to the private [havibest/kavex repository](https://github.com/havibest/kavex). Its `main` branch was verified against checkpoint `2eb87895cae66d97dbf3fd744ea6177e5b4a5de2` during the completed repository transfer.

The Cloudflare Actions workflow is preserved as `deployment/cloudflare-pages.workflow.yml`. It is outside `.github/workflows/` because the authorized GitHub App rejected writes to workflow files without the `workflows` permission. It will not run automatically in its current location. To activate later, the GitHub connection needs that permission; then move it into `.github/workflows/cloudflare-pages.yml` and configure narrowly scoped Cloudflare repository secrets and variables. The site remains deployed independently at the current Pages URL. For any Supabase-enabled frontend, use only the project URL and public publishable key as build inputs; never add a service-role key to a browser build.

## Production-readiness boundary

Zero-cost static hosting does not make a live financial platform free or production-ready. KAVEX is not a live brokerage, investment service, or custodial wallet. Before any real-money release, the project needs lawful broker/custodian and market-data providers, verified execution and payment callbacks, properly secured atomic server-side ledger operations, identity and financial-crime controls, independent reconciliation, operational monitoring and incident response, and qualified legal/compliance review. These integrations are not configured; no real trade or money movement is enabled. Provider, regulatory, payments, and operational costs may apply.
