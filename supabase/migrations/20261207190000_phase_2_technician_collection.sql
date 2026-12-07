-- PERMISSIONS.md: technicians collect home-service funds on their assigned jobs
-- and initiate their own cash handover; a cashier confirms receipt.
insert into public.permissions (code, default_roles) values
  ('finance.collect_assigned', array['technician']),
  ('finance.start_handover', array['technician']);

-- Policy predicate for home-service collection, used by the repair and custody
-- schemas in later phases. Cashier-wide collection stays on finance.collect.
create function ash_private.can_collect_repair_job(assignee_id uuid)
returns boolean language sql stable security invoker set search_path = ''
as $$
  select ash_private.has_permission('finance.collect')
    or coalesce(assignee_id = (select auth.uid()), false)
      and ash_private.has_permission('finance.collect_assigned');
$$;

revoke execute on function ash_private.can_collect_repair_job(uuid) from public, anon, authenticated;
grant execute on function ash_private.can_collect_repair_job(uuid) to authenticated;
