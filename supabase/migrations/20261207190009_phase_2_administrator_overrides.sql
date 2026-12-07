-- ASH decided on 7 December 2026 that the administrator can also receive
-- individual grants, such as cashier-only returns. Employee management and
-- deactivation stay administrator-only through is_admin(), so the
-- administrator cannot remove their own access to those.
create or replace function ash_private.set_employee_override(
  target_id uuid, requested_code text, new_allowed boolean
)
returns void language plpgsql security definer set search_path = ''
as $$
declare previous_allowed boolean;
begin
  if not ash_private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
  perform 1 from public.employees where id = target_id for update;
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
