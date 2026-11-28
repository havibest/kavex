# Security

## Current controls

- A public Supabase publishable/anon key is the only key permitted in browser code; privileged keys must remain server-side.
- RLS is enabled on all KAVEX application tables in the initial migration.
- Profiles expose only safe profile fields to authenticated client updates; roles and financial records are not client-writable.
- Financial tables have server-only mutation boundaries and nonnegative numeric checks; ledger entries are required to balance by currency at transaction end.
- Demo order buttons do not call any broker or move balances. Cashier forms do not send a payment or payout request.

## Before any real-money launch

Add verified login and recovery, MFA, KYC/AML and sanctions requirements with qualified Kenyan legal/compliance advice; signed payment/payout callbacks; anti-replay/idempotency; atomic balance reservations; independent double-entry reconciliation; secret rotation; rate limiting; fraud controls; transaction alerts; incident response; immutable admin audit; monitoring and backup/restore. Validate all RLS policies with distinct users and adversarial tests. Require a separate explicit operational release process to unlock provider-backed order execution or cash movement.

Do not put service-role, Daraja, broker, FX, LLM, or Cloudflare tokens in Git, static browser code, public configuration, screenshots, or logs. Do not grant support/admin capabilities based on client-side metadata.
