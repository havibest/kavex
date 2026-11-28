# Deployment

## Current live demo

KAVEX is deployed at [https://kavex-658.pages.dev](https://kavex-658.pages.dev). The production hostname, landing page, logo, and `/manus-routes.json` were checked and returned HTTP 200. This is a static demo site; its trading, quotes, AI signals, portfolio data, deposits, and withdrawals are illustrative or simulated.

Cloudflare documents that static requests on Pages are free and unlimited when they do not invoke Pages Functions. The current site is static and has no Pages Functions. The Free plan limits include 500 builds per month, one concurrent build, 20,000 files per site, and 25 MiB per individual file. This build has only a few small files. See [Pages Functions pricing](https://developers.cloudflare.com/pages/functions/pricing/) and [Pages limits](https://developers.cloudflare.com/pages/platform/limits/). These details support zero-cost static hosting under the current plan and usage; they do not guarantee that other account products or future services will remain free.

## GitHub CI template

The Cloudflare Actions workflow is preserved as `deployment/cloudflare-pages.workflow.yml`. It is outside `.github/workflows/` because the authorized GitHub App rejected writes to workflow files without the `workflows` permission. It will not run automatically in its current location. To activate later, the GitHub connection needs that permission; then move it into `.github/workflows/cloudflare-pages.yml` and configure narrowly scoped Cloudflare repository secrets and variables. For a Supabase-enabled frontend, add only the project URL and public publishable key as build inputs; never add a service-role key to a browser build.

The requested GitHub repository is `havibest/kavex`, private by default. The initial transfer is still in progress until the platform verifies its main branch. The existing Manus checkpoint remains the source of truth until that transfer completes.

## Production-readiness boundary

Zero-cost hosting does not make a live financial platform free or production-ready. KAVEX is not a live brokerage, investment service, or custodial wallet. Before any real-money release, the project needs lawful broker/custodian and market-data providers, verified execution and payment callbacks, properly secured atomic server-side ledger operations, identity and financial-crime controls, independent reconciliation, operational monitoring and incident response, and qualified legal/compliance review. These integrations are not configured; no real trade or money movement is enabled. Provider, regulatory, payments, and operational costs may apply.
