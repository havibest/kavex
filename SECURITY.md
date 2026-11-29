# Security

## Current controls

- A public Supabase publishable/anon key is the only key permitted in browser code; privileged keys remain server-side.
- RLS is enabled on KAVEX application tables. Financial tables have server-only mutation boundaries and nonnegative numeric checks; ledger entries are required to balance by currency at transaction end.
- The current order ticket source requests live Deriv proposals and submits a buy only after separate user confirmation; the app does not custody funds or run payment/payout transactions.
- Deriv login and registration are hosted by Deriv. KAVEX requests only the Trade scope and never asks customers to paste personal API tokens or enter Deriv passwords in KAVEX.
- OAuth Authorization Code + PKCE is processed by the JWT-protected Edge Function. It binds one-time state to the authenticated KAVEX user, consumes state once, exchanges codes server-side, encrypts access tokens with AES-GCM and a server-only key, and returns no access token to the browser.
- The `deriv_oauth_sessions` and `deriv_oauth_states` tables are server-role-only. The new migration adds explicit credential-type separation so the OAuth function discards legacy PAT-era session rows without decrypting or forwarding them.
- Account IDs, balances, Deriv feed/account content and derived analytics are not persisted by the application. The browser receives only validated account metadata and single-use account WebSocket URLs.
- Bot configuration rows are user-owned under RLS. They do not authorize or execute trades.
- The signup profile trigger copies bounded full-name and E.164 phone metadata, grants only the ordinary `user` role, and activates a profile only after Auth email confirmation.
- Admin user listing and role changes are security-definer RPCs with an empty search path and server-side `auth.uid()` role checks. Only a super-admin can change roles; targets must have verified email; changes are audited; self-escalation and removal of the final super-admin are blocked.
- Admins are not given Deriv-held customer balances. The admin portal does not treat the legacy KAVEX wallet table as a live funds ledger. Project-wide email-verification settings remain read-only in the portal until a protected Supabase Management API integration exists.
- KAVEX links customers to Deriv’s official cashier. It does not create deposits, withdrawals, or conversions. Each order remains separately confirmed; no autonomous real-account worker is enabled.

## Current deployment status

The existing production function is still the legacy PAT-based implementation. The OAuth implementation and new migration are source-only until the Deriv Web-based OAuth app is registered, its client ID and callback are configured, the migration is applied, and the function is deployed. The developer portal check still showed only the old Mavex PAT app. No OAuth or real-account end-to-end check is complete.

## Before any real-money launch

Add verified login and recovery, MFA, independent review of PKCE/origin/JWT/token-encryption behavior, secret rotation, rate limiting, transaction alerts, incident response, immutable admin audit, monitoring and backup/restore. Before any real-money launch, obtain qualified Kenyan legal/compliance advice on KYC/AML/sanctions and jurisdiction; add signed payment/payout callbacks, anti-replay/idempotency, atomic balance reservations, independent double-entry reconciliation, and adversarial RLS tests using distinct user identities. Require a separate explicit operational release process to unlock provider-backed order execution or cash movement.

Do not put service-role, Daraja, broker, FX, LLM, or Cloudflare tokens in Git, static browser code, public configuration, screenshots, or logs. Do not grant support/admin capabilities based on client-side metadata.
