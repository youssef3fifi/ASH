-- Run against the isolated development project. The fixtures are rolled back.
begin;

insert into auth.users (id, email)
select 'b0000000-0000-4000-8000-000000000001', 'admin@phase2-test.invalid'
where not exists (select from public.employees where role = 'admin');
update auth.users set raw_app_meta_data =
  '{"ash_employee":{"display_name":"Test administrator","role":"admin"}}'
where id = 'b0000000-0000-4000-8000-000000000001';
set constraints auth.ash_provision_employee immediate;

select set_config('ash_test.admin_id', (select id::text from public.employees where role = 'admin'), true);
insert into auth.users (id, email, raw_app_meta_data) values
  ('b0000000-0000-4000-8000-000000000002', 'cashier@phase2-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Test cashier',
      'role', 'cashier', 'actor_id', current_setting('ash_test.admin_id')))),
  ('b0000000-0000-4000-8000-000000000003', 'technician@phase2-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Test technician',
      'role', 'technician', 'actor_id', current_setting('ash_test.admin_id'))));

do $$
begin
  begin
    insert into auth.users (id, email, raw_app_meta_data)
    values ('b0000000-0000-4000-8000-000000000004', 'second-admin@phase2-test.invalid',
      '{"ash_employee":{"display_name":"Second administrator","role":"admin"}}');
    raise exception 'A second administrator was accepted';
  exception when unique_violation then null;
  end;
  begin
    insert into auth.users (id, email, raw_user_meta_data)
    values ('b0000000-0000-4000-8000-000000000005', 'signup@phase2-test.invalid',
      '{"ash_employee":{"display_name":"Public signup","role":"admin"}}');
    raise exception 'A public signup was accepted';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role authenticated;
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000002', true);
do $$
begin
  if (select count(*) from public.employees) <> 1
    or not ash_private.can_read_sales_invoice('b0000000-0000-4000-8000-000000000002')
    or ash_private.can_read_sales_invoice(current_setting('ash_test.admin_id')::uuid)
    or public.employee_has_permission('finance.read_costs')
    or public.employee_has_permission('finance.read_profits')
    or not ash_private.can_collect_repair_job('b0000000-0000-4000-8000-000000000003')
    or public.employee_has_permission('finance.start_handover')
  then raise exception 'Cashier defaults or employee RLS are incorrect';
  end if;
  begin
    perform public.set_employee_override('b0000000-0000-4000-8000-000000000002', 'finance.read_costs', true);
    raise exception 'A cashier granted themselves financial access';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000003', true);
do $$
begin
  if not ash_private.can_read_repair_job('b0000000-0000-4000-8000-000000000003')
    or ash_private.can_read_repair_job(null)
    or ash_private.can_read_repair_job('b0000000-0000-4000-8000-000000000002')
    or not ash_private.can_collect_repair_job('b0000000-0000-4000-8000-000000000003')
    or ash_private.can_collect_repair_job(null)
    or ash_private.can_collect_repair_job('b0000000-0000-4000-8000-000000000002')
    or not public.employee_has_permission('finance.start_handover')
    or public.employee_has_permission('finance.collect')
    or public.employee_has_permission('finance.receive_custody')
  then raise exception 'Technician assignment scope is incorrect';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
select public.set_employee_override('b0000000-0000-4000-8000-000000000002', 'finance.read_costs', true);
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000002', true);
do $$
begin
  if not public.employee_has_permission('finance.read_costs') then
    raise exception 'An individual grant was ignored';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
select public.set_employee_override('b0000000-0000-4000-8000-000000000002', 'finance.read_costs', false);
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000002', true);
do $$
begin
  if public.employee_has_permission('finance.read_costs') then
    raise exception 'An existing identity retained a revoked permission';
  end if;
end;
$$;

select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
do $$
begin
  if public.employee_has_permission('sales.returns') then
    raise exception 'The administrator has cashier returns by default';
  end if;
  perform public.set_employee_override(current_setting('ash_test.admin_id')::uuid, 'sales.returns', true);
  if not public.employee_has_permission('sales.returns') then
    raise exception 'An administrator grant was ignored';
  end if;
  perform public.set_employee_override(current_setting('ash_test.admin_id')::uuid, 'sales.returns', null);
end;
$$;

select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
select public.record_password_reset('b0000000-0000-4000-8000-000000000003');
select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000003', true);
do $$
begin
  if not (select must_change_password from public.employees) then
    raise exception 'An administrator reset did not require a password change';
  end if;
  perform public.record_password_changed();
  if (select must_change_password from public.employees) then
    raise exception 'Changing the password did not clear the requirement';
  end if;
  begin
    perform public.record_password_reset('b0000000-0000-4000-8000-000000000002');
    raise exception 'A technician reset another employee''s password';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.issue_admin_recovery_codes(current_setting('ash_test.admin_id')::uuid,
      array[repeat('a', 64)]);
    raise exception 'An application user issued administrator recovery codes';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.consume_admin_recovery_code('x@example.com', repeat('a', 64));
    raise exception 'An application user can spend recovery codes';
  exception when insufficient_privilege then null;
  end;
end;
$$;

reset role;
do $$
declare
  admin_id uuid := current_setting('ash_test.admin_id')::uuid;
  admin_email text;
begin
  select email into admin_email from auth.users where id = admin_id;
  perform public.issue_admin_recovery_codes(admin_id, array[repeat('a', 64), repeat('b', 64)]);
  if public.count_admin_recovery_codes(admin_id) <> 2 then
    raise exception 'Recovery codes were not issued';
  end if;
  if public.consume_admin_recovery_code(admin_email, repeat('c', 64)) is not null then
    raise exception 'An unknown recovery code was accepted';
  end if;
  if public.consume_admin_recovery_code('nobody@example.com', repeat('a', 64)) is not null then
    raise exception 'A recovery code worked for another email';
  end if;
  if public.consume_admin_recovery_code(upper(admin_email), repeat('a', 64)) is distinct from admin_id then
    raise exception 'A valid recovery code was refused';
  end if;
  if public.consume_admin_recovery_code(admin_email, repeat('a', 64)) is not null then
    raise exception 'A recovery code worked twice';
  end if;
  if public.count_admin_recovery_codes(admin_id) <> 1 then
    raise exception 'Recovery code count is wrong after use';
  end if;
end;
$$;
set local role authenticated;

select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
select public.set_employee_active('b0000000-0000-4000-8000-000000000002', false);
do $$
begin
  if (select count(*) from public.security_audit
    where employee_id = 'b0000000-0000-4000-8000-000000000002') <> 4 then
    raise exception 'Employee security history is incomplete or duplicated';
  end if;
  begin
    delete from public.security_audit;
    raise exception 'An application user can delete security history';
  exception when insufficient_privilege then null;
  end;
end;
$$;

select set_config('request.jwt.claim.sub', 'b0000000-0000-4000-8000-000000000002', true);
do $$
begin
  if exists (select from public.employees)
    or exists (select from public.permissions)
    or public.employee_has_permission('sales.checkout')
    or ash_private.can_read_sales_invoice('b0000000-0000-4000-8000-000000000002')
  then raise exception 'A deactivated employee retained access';
  end if;
  begin
    perform public.set_employee_active('b0000000-0000-4000-8000-000000000002', true);
    raise exception 'A deactivated employee could reactivate their account';
  exception when insufficient_privilege then null;
  end;
end;
$$;

rollback;
select 'phase_2_employee_access passed' as result;
