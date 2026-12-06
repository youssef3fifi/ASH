create schema ash_private;
revoke all on schema ash_private from public, anon, authenticated;
grant usage on schema ash_private to authenticated;

create table public.employees (
  id uuid primary key references auth.users (id) on delete restrict,
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  role text not null check (role in ('admin', 'cashier', 'technician')),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (role <> 'admin' or active)
);
create unique index employees_one_admin on public.employees (role) where role = 'admin';

create table public.permissions (
  code text primary key,
  default_roles text[] not null
);
insert into public.permissions (code, default_roles) values
  ('sales.read_own', array['cashier']),
  ('sales.read_others', array['admin']),
  ('sales.checkout', array['cashier']),
  ('sales.correct_own_shift', array['cashier']),
  ('sales.correct_history', array['admin']),
  ('sales.returns', array['cashier']),
  ('shifts.manage_own', array['cashier']),
  ('customers.manage', array['cashier']),
  ('repairs.intake', array['cashier']),
  ('repairs.assign', array['admin', 'cashier']),
  ('repairs.read_assigned', array['technician']),
  ('repairs.read_all', array['admin', 'cashier']),
  ('repairs.update_assigned', array['technician']),
  ('repairs.bill', array['cashier']),
  ('inventory.manage', array['admin']),
  ('inventory.issue_parts', array['admin', 'cashier']),
  ('inventory.request_parts', array['technician']),
  ('purchasing.manage', array['admin']),
  ('finance.collect', array['cashier']),
  ('finance.receive_custody', array['cashier']),
  ('finance.record_expense', array['cashier']),
  ('finance.manage', array['admin']),
  ('finance.read_costs', array['admin']),
  ('finance.read_profits', array['admin']),
  ('reports.read', array['admin']),
  ('commissions.manage', array['admin']),
  ('audit.read', array['admin']);

create table public.employee_permission_overrides (
  employee_id uuid references public.employees (id),
  permission_code text references public.permissions (code),
  allowed boolean not null,
  primary key (employee_id, permission_code)
);
create index employee_permission_overrides_permission_idx
  on public.employee_permission_overrides (permission_code);

create table public.security_audit (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid references public.employees (id),
  employee_id uuid not null references public.employees (id),
  operation text not null check (operation in ('employee_created', 'employee_status', 'permission_override')),
  detail jsonb not null
);
create index security_audit_employee_idx on public.security_audit (employee_id);
create index security_audit_actor_idx on public.security_audit (actor_id);

create function ash_private.is_active()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select from public.employees where id = (select auth.uid()) and active
  );
$$;

create function ash_private.is_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select from public.employees where id = (select auth.uid()) and active and role = 'admin'
  );
$$;

create function ash_private.has_permission(requested_code text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (
    select
    from public.employees as employee
    join public.permissions as permission on permission.code = requested_code
    left join public.employee_permission_overrides as override
      on override.employee_id = employee.id and override.permission_code = permission.code
    where employee.id = (select auth.uid()) and employee.active
      and coalesce(override.allowed, employee.role = any (permission.default_roles))
  );
$$;

create function public.employee_has_permission(requested_code text)
returns boolean language sql stable security invoker set search_path = ''
as $$ select ash_private.has_permission(requested_code); $$;

-- Policy predicates for the invoice and repair schemas introduced in later phases.
create function ash_private.can_read_sales_invoice(owner_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select ash_private.has_permission('sales.read_others')
    or coalesce(owner_id = (select auth.uid()), false) and ash_private.has_permission('sales.read_own');
$$;

create function ash_private.can_read_repair_job(assignee_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select ash_private.has_permission('repairs.read_all')
    or coalesce(assignee_id = (select auth.uid()), false) and ash_private.has_permission('repairs.read_assigned');
$$;

create function ash_private.set_employee_active(target_id uuid, new_active boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare previous_active boolean;
begin
  if not ash_private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  select active into strict previous_active
    from public.employees where id = target_id and role <> 'admin' for update;
  if previous_active = new_active then return; end if;
  update public.employees set active = new_active where id = target_id;
  insert into public.security_audit (actor_id, employee_id, operation, detail)
  values (auth.uid(), target_id, 'employee_status',
    jsonb_build_object('previous', previous_active, 'current', new_active));
end;
$$;

create function public.set_employee_active(target_id uuid, new_active boolean)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.set_employee_active(target_id, new_active); $$;

create function ash_private.set_employee_override(
  target_id uuid, requested_code text, new_allowed boolean
)
returns void language plpgsql security definer set search_path = ''
as $$
declare previous_allowed boolean;
begin
  if not ash_private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  perform 1 from public.employees where id = target_id and role <> 'admin' for update;
  if not found then raise exception 'Employee unavailable' using errcode = '22023'; end if;
  if not exists (select from public.permissions where code = requested_code) then
    raise exception 'Unknown permission' using errcode = '22023';
  end if;
  select allowed into previous_allowed from public.employee_permission_overrides
    where employee_id = target_id and permission_code = requested_code;
  if previous_allowed is not distinct from new_allowed then return; end if;
  if new_allowed is null then
    delete from public.employee_permission_overrides
      where employee_id = target_id and permission_code = requested_code;
  else
    insert into public.employee_permission_overrides (employee_id, permission_code, allowed)
    values (target_id, requested_code, new_allowed)
    on conflict (employee_id, permission_code) do update set allowed = excluded.allowed;
  end if;
  insert into public.security_audit (actor_id, employee_id, operation, detail)
  values (auth.uid(), target_id, 'permission_override',
    jsonb_build_object('permission', requested_code, 'previous', previous_allowed, 'current', new_allowed));
end;
$$;

create function public.set_employee_override(
  target_id uuid, requested_code text, new_allowed boolean
)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.set_employee_override(target_id, requested_code, new_allowed); $$;

-- Auth Admin supplies app metadata. User-editable metadata is never authoritative.
-- The employee and audit rows commit or roll back with Auth account creation.
create function ash_private.provision_employee()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  employee jsonb := new.raw_app_meta_data -> 'ash_employee';
  actor uuid;
  employee_role text;
begin
  if employee is null then
    raise exception 'Employee accounts must be provisioned by an administrator' using errcode = '42501';
  end if;
  actor := (employee ->> 'actor_id')::uuid;
  employee_role := employee ->> 'role';
  if actor is null and employee_role = 'admin' then
    -- The unique index serializes one-time administrator bootstrap.
    null;
  elsif employee_role in ('cashier', 'technician') and exists (
    select from public.employees where id = actor and active and role = 'admin'
  ) then
    null;
  else
    raise exception 'Invalid employee provisioning' using errcode = '42501';
  end if;
  insert into public.employees (id, display_name, role)
  values (new.id, employee ->> 'display_name', employee_role);
  insert into public.security_audit (actor_id, employee_id, operation, detail)
  values (actor, new.id, 'employee_created', jsonb_build_object('role', employee_role));
  return new;
end;
$$;

create trigger ash_provision_employee after insert on auth.users
for each row execute function ash_private.provision_employee();

alter table public.employees enable row level security;
alter table public.permissions enable row level security;
alter table public.employee_permission_overrides enable row level security;
alter table public.security_audit enable row level security;

create policy employee_read on public.employees for select to authenticated using (
  (id = (select auth.uid()) and active) or (select ash_private.is_admin())
);
create policy permission_read on public.permissions for select to authenticated
  using ((select ash_private.is_active()));
create policy override_read on public.employee_permission_overrides for select to authenticated using (
  (employee_id = (select auth.uid()) and (select ash_private.is_active())) or (select ash_private.is_admin())
);
create policy audit_read on public.security_audit for select to authenticated
  using ((select ash_private.has_permission('audit.read')));

revoke all on public.employees, public.permissions, public.employee_permission_overrides,
  public.security_audit from public, anon, authenticated;
grant select on public.employees, public.permissions, public.employee_permission_overrides,
  public.security_audit to authenticated;

revoke execute on all functions in schema ash_private from public, anon, authenticated;
grant execute on function ash_private.is_active(), ash_private.is_admin(),
  ash_private.has_permission(text), ash_private.can_read_sales_invoice(uuid),
  ash_private.can_read_repair_job(uuid), ash_private.set_employee_active(uuid, boolean),
  ash_private.set_employee_override(uuid, text, boolean) to authenticated;

revoke all on function public.employee_has_permission(text),
  public.set_employee_active(uuid, boolean), public.set_employee_override(uuid, text, boolean)
  from public, anon, authenticated;
grant execute on function public.employee_has_permission(text),
  public.set_employee_active(uuid, boolean), public.set_employee_override(uuid, text, boolean)
  to authenticated;
