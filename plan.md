# KAVEX — Implementation Plan

## Product scope and implementation approach

Build KAVEX as a responsive trading terminal and account platform for Kenyan users. The application surface covers public overview, account access, dashboard, markets, trading terminal, cashier, portfolio, AI trading, activity/statements, profile/security, notifications, and a role-gated administrative console. The first working build will emphasize a complete, navigable experience and interactive paper-trading flows. Any market quotes, FX rates, AI signals, balances, payments, payouts, and orders not returned by a verified provider or persisted through a verified backend must be labelled sample/simulated; no user action may be represented as a real deposit, withdrawal, or executed brokerage order without those integrations.

The web application uses React, TypeScript, Vite, reusable components, route-aware state, responsive layouts, and a Node server only where server-side secrets or API requests are needed. Supabase is the intended persistence/auth service: project configuration must keep credentials server-side, establish an explicit schema/migration path, and enforce user ownership with RLS; browser code may receive only public configuration. Financial mutations are designed as server-validated, idempotent operations and never accept client-authoritative balances or prices. The application will include provider adapters for market data, FX, M-Pesa, payment, and execution services, defaulting to unavailable/test behavior until individually configured and verified. A demo/paper-trading mode supports exploration without implying custody or real execution.

Repository delivery uses the Webdev project's owner-authorized GitHub connection flow to create/connect a private `kavex` repository and save the implementation there. Cloudflare Pages deployment is prepared with a static build and CI configuration; actual deployment remains pending Cloudflare account authorization, account/project details, and required secrets. Do not report either external connection as complete until verified.

## Project structure

- `src/app/`: application shell, routes, page layouts, global providers, and responsive navigation.
- `src/components/`: common controls, chart primitives, cards, tables, dialogs, status labels, and notification UI.
- `src/features/`: dashboard, markets/trading, cashier, portfolio, AI trading, account/security, activity, and administration feature modules.
- `src/lib/`: formatting, validation, paper-trading rules, feature flags, Supabase/browser-safe client, and shared domain types.
- `server/`: optional API endpoints, server-only Supabase client, provider adapters, and guards for privileged financial operations.
- `supabase/migrations/`: versioned schema for profiles, wallets, ledger, quotes, payments, instruments, candles, watchlists, orders, positions, trades, bots, signals, notifications, audit events, and policies/RPCs.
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
- **Brand Voice:** Short, direct, numerate, transparent about risk and connection state. Example lines: “Your capital. Clearly accounted for.” “Paper mode — no real orders are sent.”
- **Wordmark & Logo:** Custom angular K made from two opposing market bars, paired with a spaced KAVEX wordmark rather than a default-font-only logo.
- **Signature Brand Color:** Signal cyan `#27D7E7`, reserved for KAVEX identity and AI/system intelligence.

## Integration and delivery boundaries

Supabase, GitHub, and Cloudflare status will be read from the relevant connector/project configuration, not assumed from a user's account-level statement. Never place a Supabase service-role key, payment secret, or Cloudflare token in frontend code or committed files. `SUPABASE_URL` and public anon/publishable key may be declared for server and client as appropriate; privileged keys are server-only. Do not create or alter live financial tables before inspecting the actual Supabase project and receiving the intended schema approval/confirmation if existing production data could be affected. All funds, market execution, KES payouts, FX conversions, and AI automation remain disabled until providers and safety controls are verified.

Cloudflare Pages build configuration will target a static frontend build; if the API server is deployed separately, document that split and route only supported API paths to that server. GitHub Actions must not deploy until Cloudflare account ID, project name, and deployment token are provided through secret-safe configuration.
