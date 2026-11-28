# Deployment

## Cloudflare Pages target

The frontend is a static Vite site; build with `corepack pnpm@10.18.0 install --frozen-lockfile && corepack pnpm@10.18.0 build`, publish `dist/`, and configure SPA fallback to `/index.html`. The GitHub Actions file in `.github/workflows/cloudflare-pages.yml` expects repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`, plus a Pages project named `kavex`. For a production Supabase-backed frontend, configure `VITE_SUPABASE_URL` and the publishable `VITE_SUPABASE_ANON_KEY` as build variables; never set the service-role key as a Vite variable.

The demo site is deployed at [https://kavex-658.pages.dev](https://kavex-658.pages.dev). The production hostname and route manifest were verified with HTTP 200. Trading and cash movement remain demo-only; do not expose the app as a real brokerage product before the legal, compliance, market-data, payments, execution, and security gates are complete.

## GitHub

The repository is intended to be private and named `kavex`. The Webdev owner-confirmed GitHub canonical transfer is still pending; the project's current canonical provider remains Manus. A connected GitHub repository is separate from a successful Cloudflare Pages publication.
