-- Create the application profile at signup, including while Supabase email confirmation is pending.
-- Metadata is untrusted input: constrain lengths and accept only E.164 phone numbers.
create schema if not exists private;

create or replace function private.handle_new_kavex_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  submitted_name text;
  submitted_phone text;
begin
  submitted_name := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 120), '');
  submitted_phone := new.raw_user_meta_data ->> 'phone_e164';

  if submitted_phone is not null and submitted_phone !~ '^\+[1-9][0-9]{7,14}$' then
    submitted_phone := null;
  end if;

  insert into public.profiles (id, full_name, phone_e164)
  values (new.id, submitted_name, submitted_phone)
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'user')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

revoke all on function private.handle_new_kavex_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_kavex on auth.users;
create trigger on_auth_user_created_kavex
  after insert on auth.users
  for each row execute function private.handle_new_kavex_user();

-- Mark the profile active only when Supabase Auth records confirmation, not from browser metadata.
create or replace function private.activate_kavex_profile_after_confirmation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.email_confirmed_at is null and new.email_confirmed_at is not null then
    update public.profiles
       set account_status = 'ACTIVE', updated_at = now()
     where id = new.id and account_status = 'PENDING_VERIFICATION';
  end if;
  return new;
end;
$$;

revoke all on function private.activate_kavex_profile_after_confirmation() from public, anon, authenticated;
drop trigger if exists on_auth_email_confirmed_kavex on auth.users;
create trigger on_auth_email_confirmed_kavex
  after update of email_confirmed_at on auth.users
  for each row
  when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function private.activate_kavex_profile_after_confirmation();
