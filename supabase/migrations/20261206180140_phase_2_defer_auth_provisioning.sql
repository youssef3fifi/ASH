-- Auth Admin writes app metadata after inserting the Auth user, in the same transaction.
-- Validate the final row so provisioning and its audit still commit atomically.
create or replace function ash_private.provision_employee()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  employee jsonb;
  actor uuid;
  employee_role text;
begin
  select raw_app_meta_data -> 'ash_employee' into employee
    from auth.users where id = new.id;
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

drop trigger ash_provision_employee on auth.users;
create constraint trigger ash_provision_employee
after insert on auth.users deferrable initially deferred
for each row execute function ash_private.provision_employee();
