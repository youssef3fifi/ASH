-- Phase 6: names of the people on repair jobs.
--
-- Employees can only read their own row (administrators read all). Cashiers
-- assign technicians and read job history, so they need the names of their
-- colleagues: id, display name, role and whether the account is active.
-- Nothing else about an employee is returned.

create function ash_private.repair_staff()
returns table (id uuid, display_name text, role text, active boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (ash_private.has_permission('repairs.read_all') or ash_private.has_permission('repairs.read_assigned')
      or ash_private.has_permission('repairs.assign') or ash_private.has_permission('inventory.issue_parts')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  return query select employee.id, employee.display_name, employee.role::text, employee.active
    from public.employees as employee order by employee.display_name;
end;
$$;

create function public.repair_staff()
returns table (id uuid, display_name text, role text, active boolean)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.repair_staff(); $$;

revoke all on function ash_private.repair_staff() from public, anon, authenticated;
grant execute on function ash_private.repair_staff() to authenticated;
revoke all on function public.repair_staff() from public, anon, authenticated;
grant execute on function public.repair_staff() to authenticated;
