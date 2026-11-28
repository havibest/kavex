# Deployment

## Cloudflare Pages target

The frontend is a static Vite site; build with `corepack pnpm@10.18.0 install --frozen-lockfile && corepack pnpm@10.18.0 build`, publish `dist/`, and configure SPA fallback to `/index.html`. The GitHub Actions file in `.github/workflows/cloudflare-pages.yml` expects repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, plus a Pages project named `kavex`. For a production Supabase-backed frontend, configure `VITE_SUPABASE_URL` and the publishable `VITE_SUPABASE_ANON_KEY` as build variables; never set the service-role key as a Vite variable.

Cloudflare's API connector is currently not enabled and no Pages deployment was run. Confirm the Cloudflare connector/account and provision scoped secrets before enabling deploys. Do not expose the app publicly as a real brokerage product before the legal, compliance, market-data, payments, execution, and security gates are complete.

## GitHub

The repository is intended to be private and named `kavex`. Use the Webdev project owner-confirmed GitHub canonical transfer workflow, not a second unscoped clone or ad-hoc token. A connected GitHub repository is separate from a successful Cloudflare Pages publication.
