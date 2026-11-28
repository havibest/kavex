-- Server-enforced administration APIs. Browser users cannot write user_roles or audit_logs directly.
-- Deriv-held balances are deliberately excluded: they are not KAVEX ledger values.

create or replace function public.admin_list_users(p_limit integer default 50, p_offset integer default 0)
returns table (
  user_id uuid,
  email text,
  full_name text,
  phone_e164 text,
  account_status text,
  email_confirmed_at timestamptz,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  roles text[]
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles r
    where r.user_id = auth.uid()
      and r.role = any(array['support','finance_admin','super_admin']::text[])
  ) then
    raise exception 'Admin access required' using errcode = '42501';
  end if;

  return query
  select u.id, u.email::text, p.full_name, p.phone_e164, p.account_status,
         u.email_confirmed_at, u.created_at, u.last_sign_in_at,
         coalesce(array_agg(r.role order by r.role) filter (where r.role is not null), array[]::text[])
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.user_roles r on r.user_id = u.id
  group by u.id, p.full_name, p.phone_e164, p.account_status
  order by u.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100)
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_grant_role(p_target_user_id uuid, p_role text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed_rows integer;
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'super_admin'
  ) then
    raise exception 'Super-admin access required' using errcode = '42501';
  end if;
  if p_target_user_id is null or p_target_user_id = auth.uid() then
    raise exception 'Role changes must target another account' using errcode = '22023';
  end if;
  if p_role is null or p_role not in ('support','finance_admin','super_admin') then
    raise exception 'Unsupported administrative role' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_target_user_id) then
    raise exception 'User not found' using errcode = '22023';
  end if;
  if not exists (select 1 from auth.users u where u.id = p_target_user_id and u.email_confirmed_at is not null) then
    raise exception 'Only email-verified accounts can receive administrative roles' using errcode = '23514';
  end if;

  if p_role = 'super_admin' then
    perform pg_advisory_xact_lock(917341284113::bigint);
  end if;

  insert into public.user_roles (user_id, role)
  values (p_target_user_id, p_role)
  on conflict (user_id, role) do nothing;
  get diagnostics changed_rows = row_count;

  if changed_rows > 0 then
    insert into public.audit_logs (actor_user_id, subject_user_id, action, target_type, target_id, metadata)
    values (auth.uid(), p_target_user_id, 'ROLE_GRANTED', 'USER_ROLE', p_target_user_id::text,
            jsonb_build_object('role', p_role));
  end if;
  return changed_rows > 0;
end;
$$;

create or replace function public.admin_revoke_role(p_target_user_id uuid, p_role text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  changed_rows integer;
  super_admin_count bigint;
begin
  if auth.uid() is null or not exists (
    select 1 from public.user_roles r where r.user_id = auth.uid() and r.role = 'super_admin'
  ) then
    raise exception 'Super-admin access required' using errcode = '42501';
  end if;
  if p_target_user_id is null or p_target_user_id = auth.uid() then
    raise exception 'Role changes must target another account' using errcode = '22023';
  end if;
  if p_role is null or p_role not in ('support','finance_admin','super_admin') then
    raise exception 'Unsupported administrative role' using errcode = '22023';
  end if;

  if p_role = 'super_admin' then
    perform pg_advisory_xact_lock(917341284113::bigint);
    select count(*) into super_admin_count
    from public.user_roles r where r.role = 'super_admin';
    if super_admin_count <= 1 then
      raise exception 'Cannot remove the final super-admin' using errcode = '23514';
    end if;
  end if;

  delete from public.user_roles r
  where r.user_id = p_target_user_id and r.role = p_role;
  get diagnostics changed_rows = row_count;

  if changed_rows > 0 then
    insert into public.audit_logs (actor_user_id, subject_user_id, action, target_type, target_id, metadata)
    values (auth.uid(), p_target_user_id, 'ROLE_REVOKED', 'USER_ROLE', p_target_user_id::text,
            jsonb_build_object('role', p_role));
  end if;
  return changed_rows > 0;
end;
$$;

revoke all on function public.admin_list_users(integer, integer) from public, anon;
revoke all on function public.admin_grant_role(uuid, text) from public, anon;
revoke all on function public.admin_revoke_role(uuid, text) from public, anon;
grant execute on function public.admin_list_users(integer, integer) to authenticated;
grant execute on function public.admin_grant_role(uuid, text) to authenticated;
grant execute on function public.admin_revoke_role(uuid, text) to authenticated;
