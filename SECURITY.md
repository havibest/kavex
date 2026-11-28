# Security

## Current controls

- A public Supabase publishable/anon key is the only key permitted in browser code; privileged keys must remain server-side.
- RLS is enabled on all KAVEX application tables in the initial migration.
- Profiles expose only safe profile fields to authenticated client updates; roles and financial records are not client-writable.
- Financial tables have server-only mutation boundaries and nonnegative numeric checks; ledger entries are required to balance by currency at transaction end.
- The current order ticket source requests live Deriv proposals and only submits a buy after separate user confirmation; the app does not custody funds or run payment/payout transactions.
- Deriv OAuth uses authorization code + PKCE; callback state is validated and consumed before exchange. The browser receives a short-lived account-scoped WebSocket OTP URL, not the OAuth token.
- The `deriv_oauth_sessions` table denies `public`, `anon`, and `authenticated` grants. The Edge Function encrypts tokens with AES-GCM and a server-only key, verifies the KAVEX user, checks account authorization, and returns `Cache-Control: no-store` responses.
- Bot configuration rows are user-owned under RLS. Deriv feed/account/derived analytics remain transient and must not be saved in the database or browser storage.
- The source contains user-confirmed Deriv buy/sell actions but is not deployed or verified against a live account. No autonomous real-account worker is enabled; no trade has been sent as part of implementation or tests.

The function source is not yet deployed and its required secrets/OAuth registration are not configured. These controls describe source and applied schema, not a verified live OAuth security review.

## Before any real-money launch

Add verified login and recovery, MFA, independent review of PKCE/origin/JWT/token-encryption behavior, secret rotation, rate limiting, transaction alerts, incident response, immutable admin audit, monitoring and backup/restore. Before any real-money launch, obtain qualified Kenyan legal/compliance advice on KYC/AML/sanctions and jurisdiction; add signed payment/payout callbacks, anti-replay/idempotency, atomic balance reservations, independent double-entry reconciliation, and adversarial RLS tests using distinct user identities. Require a separate explicit operational release process to unlock provider-backed order execution or cash movement.

Do not put service-role, Daraja, broker, FX, LLM, or Cloudflare tokens in Git, static browser code, public configuration, screenshots, or logs. Do not grant support/admin capabilities based on client-side metadata.
