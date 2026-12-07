-- ASH decided on 7 December 2026 to rely less on recovery email (Supabase's
-- email rate limit). The administrator sets a temporary password for an
-- employee, who must change it at the next sign-in. The administrator recovers
-- their own account with one-time recovery codes. Email recovery stays as a backup.

alter table public.employees
  add column must_change_password boolean not null default false;

alter table public.security_audit drop constraint security_audit_operation_check;
alter table public.security_audit add constraint security_audit_operation_check
  check (operation in ('employee_created', 'employee_status', 'permission_override',
    'password_reset', 'password_changed', 'recovery_codes_issued', 'recovery_code_used'));

-- Only SHA-256 hashes of high-entropy codes are stored.
create table ash_private.admin_recovery_codes (
  id bigint generated always as identity primary key,
  employee_id uuid not null references public.employees (id),
  code_hash text not null unique check (code_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  used_at timestamptz
);
create index admin_recovery_codes_employee_idx on ash_private.admin_recovery_codes (employee_id);
alter table ash_private.admin_recovery_codes enable row level security;
revoke all on ash_private.admin_recovery_codes from public, anon, authenticated;

create function ash_private.revoke_sessions(target_id uuid)
returns void language sql security definer set search_path = ''
as $$ delete from auth.sessions where user_id = target_id; $$;

-- Called by the administrator's session after Auth Admin sets the temporary password.
create function ash_private.record_password_reset(target_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not ash_private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  update public.employees set must_change_password = true
    where id = target_id and role <> 'admin';
  if not found then raise exception 'Employee unavailable' using errcode = '22023'; end if;
  perform ash_private.revoke_sessions(target_id);
  insert into public.security_audit (actor_id, employee_id, operation, detail)
  values (auth.uid(), target_id, 'password_reset', '{}'::jsonb);
end;
$$;

create function public.record_password_reset(target_id uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.record_password_reset(target_id); $$;

-- Called by the employee's own session after changing their password.
create function ash_private.record_password_changed()
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not ash_private.is_active() then
    raise exception 'Active employee required' using errcode = '42501';
  end if;
  update public.employees set must_change_password = false where id = auth.uid();
  insert into public.security_audit (actor_id, employee_id, operation, detail)
  values (auth.uid(), auth.uid(), 'password_changed', '{}'::jsonb);
end;
$$;

create function public.record_password_changed()
returns void language sql security invoker set search_path = ''
as $$ select ash_private.record_password_changed(); $$;

-- Server-only (service role): replace the administrator's unused codes.
create function public.issue_admin_recovery_codes(admin_id uuid, code_hashes text[])
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select from public.employees where id = admin_id and role = 'admin' and active) then
    raise exception 'Administrator unavailable' using errcode = '22023';
  end if;
  if coalesce(array_length(code_hashes, 1), 0) not between 1 and 20 then
    raise exception 'Invalid recovery codes' using errcode = '22023';
  end if;
  delete from ash_private.admin_recovery_codes where employee_id = admin_id and used_at is null;
  insert into ash_private.admin_recovery_codes (employee_id, code_hash)
    select admin_id, unnest(code_hashes);
  insert into public.security_audit (actor_id, employee_id, operation, detail)
  values (admin_id, admin_id, 'recovery_codes_issued',
    jsonb_build_object('count', array_length(code_hashes, 1)));
end;
$$;

-- Server-only (service role): spend one code. Returns the administrator id, or null.
create function public.consume_admin_recovery_code(admin_email text, code_hash text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  admin_id uuid;
  code_id bigint;
begin
  select employee.id into admin_id
    from public.employees as employee join auth.users as account on account.id = employee.id
    where employee.role = 'admin' and employee.active
      and lower(account.email) = lower(btrim(admin_email));
  if admin_id is null then return null; end if;
  select id into code_id from ash_private.admin_recovery_codes as code
    where code.employee_id = admin_id and code.code_hash = consume_admin_recovery_code.code_hash
      and code.used_at is null
    for update;
  if code_id is null then return null; end if;
  update ash_private.admin_recovery_codes set used_at = now() where id = code_id;
  perform ash_private.revoke_sessions(admin_id);
  insert into public.security_audit (actor_id, employee_id, operation, detail)
  values (admin_id, admin_id, 'recovery_code_used', jsonb_build_object('code', code_id));
  return admin_id;
end;
$$;

create function public.count_admin_recovery_codes(admin_id uuid)
returns integer language sql stable security definer set search_path = ''
as $$
  select count(*)::integer from ash_private.admin_recovery_codes
  where employee_id = admin_id and used_at is null;
$$;

revoke execute on function ash_private.revoke_sessions(uuid), ash_private.record_password_reset(uuid),
  ash_private.record_password_changed() from public, anon, authenticated;
grant execute on function ash_private.record_password_reset(uuid),
  ash_private.record_password_changed() to authenticated;

revoke execute on function public.record_password_reset(uuid), public.record_password_changed(),
  public.issue_admin_recovery_codes(uuid, text[]), public.consume_admin_recovery_code(text, text),
  public.count_admin_recovery_codes(uuid)
  from public, anon, authenticated;
grant execute on function public.record_password_reset(uuid), public.record_password_changed()
  to authenticated;
grant execute on function public.issue_admin_recovery_codes(uuid, text[]),
  public.consume_admin_recovery_code(text, text), public.count_admin_recovery_codes(uuid)
  to service_role;
