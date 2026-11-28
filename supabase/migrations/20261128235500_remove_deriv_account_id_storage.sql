-- Account identifiers are revalidated against Deriv on each OTP request and are not stored.
-- The previous migration was applied, but a read-only check confirmed this table had zero rows.
alter table public.deriv_oauth_sessions drop column if exists allowed_account_ids;
