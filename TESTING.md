# Testing

Run `corepack pnpm@10.18.0 check`, `corepack pnpm@10.18.0 test`, and `corepack pnpm@10.18.0 build` before release. Keep market quote, FX math, schema-policy, auth access, and paper order behavior tests deterministic. Test the UI at narrow mobile widths and keyboard navigation. Do not use production account data or perform financial writes as part of tests.

Supabase development, testing, and production project data may be shared. Read-only inspection is safe; migrations must be additive unless a separately reviewed change explicitly authorizes a destructive operation. Validate RLS using separate user identities and verify that users cannot read or mutate other users' wallet, ledger, payment, order, position, bot, and notification records. Verify that anonymous/authenticated roles cannot mutate financial tables or user role assignments.

The current preview has build/type checks and a paper-only UI. It has not completed live-provider integration, adversarial RLS tests, or compliance review. A clean frontend build is not evidence of trading-system readiness.
