# KAVEX — Implementation Plan

## Product scope and implementation approach

Pivot the existing React/TypeScript/Vite workspace into KAVEX Trader, a Deriv-connected trading terminal. Use current Deriv OAuth 2.0 authorization-code with PKCE and current Options API architecture: obtain an account-scoped, single-use WebSocket OTP URL with REST, then connect authenticated WebSockets for account balance, proposals, buy/sell, portfolio, profit table and open-contract updates. Public market data uses Deriv's public WebSocket. The user-provided registered "Mavex" App ID `355CG3fKCk7vaSKzCyrvC` is the OAuth `client_id`; keep `VITE_DERIV_APP_ID=1089` only for the legacy v3 public-feed fallback, not as an OAuth client or current authenticated socket ID.

Use Supabase Auth and Postgres Free for user identity and user-authored bot configuration. Only the public Supabase URL and publishable key enter the browser bundle. Any Deriv OAuth code exchange and authenticated-account OTP issuance belongs in a server-only Edge Function. Do not expose the Deriv access token to browser JavaScript or store it in client-readable tables; if persisted server-side, encrypt it with a dedicated secret and bind it to the authenticated Supabase user. The OAuth function cannot work until its secrets and exact HTTPS callback are configured and the function is deployed with JWT verification enabled.

All trading actions use the user's explicitly selected Deriv account. Never submit orders during implementation or validation. The source trade ticket displays account mode and a fresh proposal before a buy; real-account confirmation also requires typing `BUY`. This UI is not deployed or verified. Its stake cap and daily-loss threshold are browser-side only and cannot guarantee account risk. Autonomous AI trading stays disabled: there is no server-enforced risk worker or live kill switch. A user sell request cannot reverse a submitted contract.

Deriv API User Terms state that API-originated content may not be stored, and may only be cached up to 24 hours. Do not persist Deriv ticks, candles, balances, contracts, API-derived signals, or backtest output to Supabase. Persist user-authored strategy configuration only. Keep API-derived signals/backtests ephemeral in memory. Cashier links are outbound to Deriv; KAVEX does not custody funds, process M-Pesa, or promise KES conversion/payout. Do not promise all trading or market access is cost-free; free tiers and Deriv account/product costs or restrictions are outside this repository's control.

The repository is connected to `havibest/kavex` on GitHub. Static Cloudflare Pages remains the user's only intended hosting target; do not publish this project to Manus hosting. The existing Pages site remains the earlier build. This source is not deployed until secure Supabase OAuth settings and production frontend variables are configured and the production callback is registered.

## Project structure

- `src/app/`: application shell, routes, page layouts, global providers, and responsive navigation.
- `src/components/`: common controls, chart primitives, cards, tables, dialogs, status labels, and notification UI.
- `src/pages/LiveTradingPages.tsx`: actual account-backed dashboard, live market panel, manual trade ticket, portfolio/history, cashier boundary and disabled automation status.
- `src/lib/deriv.ts`: typed Deriv WebSocket client with request IDs, timeouts, subscriptions, safe disconnect, market-data and trade methods.
- `src/lib/deriv-auth.ts`: OAuth PKCE setup/callback state validation; no confidential token exchange in browser code.
- `src/lib/supabase.ts`: public browser-safe Supabase client; profile and strategy configuration access only.
- `supabase/functions/deriv-oauth/`: server-only code exchange, encrypted per-user token storage, account discovery and one-time OTP issuance.
- `supabase/migrations/`: additive private encrypted OAuth session storage and user-owned strategy configuration policies; no client financial ledger mutations.
- `public/`: route manifest, icons, metadata, and static assets.
- `.github/workflows/`: static build checks and Cloudflare Pages deployment workflow, enabled only when its scoped credentials and project identifiers are configured.
- Root documentation: `README.md`, `ARCHITECTURE.md`, `DATABASE.md`, `AI_TRADING.md`, `SECURITY.md`, `DEPLOYMENT.md`, `TESTING.md`, `CHANGELOG.md`, and `.env.example`.

## Design

Three style directions considered: Institutional market terminal (~0.06), Editorial wealth journal (~0.04), and Neo-brutalist fintech lab (~0.03). Choose **Institutional market terminal**, matching the supplied KAVEX brief.

- **Design Movement:** Contemporary institutional trading terminal: precise information hierarchy, data-dense panels, restrained motion, and a polished mobile adaptation.
- **Core Principles:** Truthful data state; rapid scanning and decisive actions; strict separation of available/reserved/AI-allocated funds; responsive controls with accessible focus and labels.
- **Color Philosophy:** Deep ink backgrounds reduce glare; slate surfaces separate market modules; electric cyan marks the platform’s own intelligence/navigation layer; emerald and rose communicate direction, not decoration; amber indicates warnings and pending integration.
- **Layout Paradigm:** Persistent left rail on wide screens, compact top market ribbon, asymmetric dashboard workspace with a dominant portfolio/chart panel and narrower action/watchlist rail; mobile collapses navigation and surfaces high-priority actions first.
- **Signature Elements:** Angular K monogram with a split-price-bar motif; fine luminous cyan chart crosshair/line accents; small connection-state chips attached to every live-data-dependent module.
- **Interaction Philosophy:** Fast, keyboard-friendly navigation; reversible controls by default; explicit confirmation for state-changing actions; clear distinction between previews and committed changes.
- **Animation:** Brief 120–180 ms transitions for focus, tabs, and drawers; low-amplitude price flashes only when real update events exist; no simulated live ticks presented as real data; honor reduced-motion preferences.
- **Typography System:** Inter for interface text and JetBrains Mono for prices, IDs, order values, and timestamps; tabular numerals; compact but legible hierarchy with generous line-height in explanatory copy.
- **Brand Essence:** A disciplined KES-to-global-markets workspace for Kenyan self-directed traders, with visible controls and an AI layer that explains itself; **precise, candid, capable**.
- **Brand Voice:** Short, direct, numerate, transparent about risk and connection state. Example lines: “Account disconnected — connect Deriv to load live balances.” “Every order shows its stake at risk before confirmation.”
- **Wordmark & Logo:** Custom angular K made from two opposing market bars, paired with a spaced KAVEX wordmark rather than a default-font-only logo.
- **Signature Brand Color:** Signal cyan `#27D7E7`, reserved for KAVEX identity and AI/system intelligence.

## Integration and delivery boundaries

Never place Deriv access tokens, Supabase service-role keys, OAuth client secrets, payment secrets, or Cloudflare tokens in the browser bundle or committed files. The database is shared by preview and production, so apply only reviewed additive migrations. Do not store API-originated Deriv market/account content in Supabase. OAuth requires a Deriv-registered client and an exactly allowlisted redirect URI. Keep live order placement user-confirmed and do not operate the connected account while coding or testing. Don't claim production readiness until OAuth and a virtual-account read-only connection are verified.

Cloudflare Pages serves the static frontend. Supabase Edge Functions (on Free quotas) provide only OAuth exchange and OTP mediation; no paid API is required by the code, but free-tier quotas, third-party availability, and trading product costs are not guaranteed. Never report OAuth, live data, or trading as connected until the user's registered Deriv app and server secrets are configured and a non-transaction read-only connection is verified.
