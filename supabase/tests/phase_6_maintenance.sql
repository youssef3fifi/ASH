-- Phase 6 acceptance checks. Run against the isolated development project
-- after the Phase 2 to 6 migrations. Every fixture is rolled back.
begin;

insert into auth.users (id, email)
select 'e6000000-0000-4000-8000-000000000001', 'admin@phase6-test.invalid'
where not exists (select from public.employees where role = 'admin');
update auth.users set raw_app_meta_data =
  '{"ash_employee":{"display_name":"Test administrator","role":"admin"}}'
where id = 'e6000000-0000-4000-8000-000000000001';
set constraints auth.ash_provision_employee immediate;
select set_config('ash_test.admin_id', (select id::text from public.employees where role = 'admin'), true);
insert into auth.users (id, email, raw_app_meta_data) values
  ('e6000000-0000-4000-8000-000000000002', 'cashier@phase6-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Phase6 cashier',
      'role', 'cashier', 'actor_id', current_setting('ash_test.admin_id')))),
  ('e6000000-0000-4000-8000-000000000003', 'tech1@phase6-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Phase6 tech one',
      'role', 'technician', 'actor_id', current_setting('ash_test.admin_id')))),
  ('e6000000-0000-4000-8000-000000000004', 'tech2@phase6-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Phase6 tech two',
      'role', 'technician', 'actor_id', current_setting('ash_test.admin_id'))));

create temporary table phase6 (name text primary key, id uuid, amount numeric) on commit drop;
grant all on phase6 to authenticated;

create function pg_temp.expect_error(statement text, code text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Expected % but the statement succeeded: %', code, statement;
exception when others then
  if sqlerrm <> code then raise; end if;
end;
$$;
create function pg_temp.as_employee(target text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', target, true); $$;
create function pg_temp.cashier() returns void language sql as
  $$ select pg_temp.as_employee('e6000000-0000-4000-8000-000000000002'); $$;
create function pg_temp.tech1() returns void language sql as
  $$ select pg_temp.as_employee('e6000000-0000-4000-8000-000000000003'); $$;
create function pg_temp.tech2() returns void language sql as
  $$ select pg_temp.as_employee('e6000000-0000-4000-8000-000000000004'); $$;
create function pg_temp.admin() returns void language sql as
  $$ select pg_temp.as_employee(current_setting('ash_test.admin_id')); $$;
create function pg_temp.id_of(target text) returns uuid language sql as
  $$ select id from phase6 where name = target $$;
-- Owner reads, not through the employee's access.
create function pg_temp.available(target uuid) returns numeric language sql security definer as
  $$ select coalesce(sum(quantity_available), 0) from public.stock_lots where product_id = target $$;
create function pg_temp.lot_available(target uuid) returns numeric language sql security definer as
  $$ select quantity_available from public.stock_lots where id = target $$;
create function pg_temp.account(target text) returns numeric language sql security definer as
  $$ select coalesce(sum(amount), 0) from public.fund_movements where account = target $$;
create function pg_temp.custody(target uuid) returns numeric language sql security definer as
  $$ select coalesce(sum(amount), 0) from public.fund_movements where account = 'custody' and custodian_id = target $$;
create function pg_temp.balance(target uuid) returns numeric language sql security definer as
  $$ select balance from public.repair_invoice_balances where invoice_id = target $$;
create function pg_temp.part_cost(target uuid) returns table (rows bigint, quantity numeric, cost numeric)
language sql security definer as $$
  select count(*), coalesce(sum(cost.quantity), 0), coalesce(sum(cost.quantity * cost.unit_cost), 0)
  from public.repair_invoice_costs as cost join public.repair_invoice_lines as line on line.id = cost.line_id
  where line.part_id = target $$;
create function pg_temp.job_events(target uuid, event_kind text) returns bigint language sql security definer as
  $$ select count(*) from public.repair_job_events where job_id = target and kind = event_kind $$;

set local role authenticated;

-- Fixtures: a part with an older lot (cost 100), a product to sell, fees.
select pg_temp.admin();
do $$
declare
  piece smallint := (select id from public.units where code = 'piece');
  retail smallint := (select id from public.price_lists where code = 'retail');
begin
  insert into phase6 (name, id) values
    ('part', public.save_product(jsonb_build_object('name', 'Phase6 capacitor', 'base_unit_id', piece,
      'prices', jsonb_build_object(retail::text, 120)))),
    ('filter', public.save_product(jsonb_build_object('name', 'Phase6 filter', 'base_unit_id', piece,
      'prices', jsonb_build_object(retail::text, 80))));
  perform public.record_opening_stock(pg_temp.id_of('part'), piece, 5, 100, null, null, gen_random_uuid());
  perform public.record_opening_stock(pg_temp.id_of('filter'), piece, 3, 30, null, null, gen_random_uuid());
  insert into phase6 (name, id) values ('old_lot', (select id from public.stock_lots
    where product_id = pg_temp.id_of('part')));
  perform public.save_maintenance_settings(50, 150);
end;
$$;

-- Customers: a duplicate phone is allowed; addresses are kept.
do $$
declare first uuid; second uuid;
begin
  perform pg_temp.cashier();
  first := public.save_customer(jsonb_build_object('name', 'Phase6 Customer', 'phone', '01000006001',
    'address', 'Nasr City, street 9'));
  second := public.save_customer(jsonb_build_object('name', 'Phase6 Brother', 'phone', '01000006001'));
  if (select count(*) from public.customers where phone = '01000006001') <> 2 then
    raise exception 'A duplicate phone was blocked';
  end if;
  if (select count(*) from public.customer_addresses where customer_id = first) <> 1 then
    raise exception 'The address was not saved';
  end if;
  perform public.add_customer_address(first, 'Work', 'Heliopolis');
  perform public.create_complaint(jsonb_build_object('customer_id', first, 'details', 'Late delivery'));
  perform public.save_product_request(jsonb_build_object('customer_id', first, 'product_id', pg_temp.id_of('filter'),
    'quantity', 1));
  insert into phase6 (name, id) values ('customer', first);
end;
$$;

-- A workshop job: fee from settings, technician assigned, parts issued from the
-- older lot. Technicians see only their jobs and never costs.
do $$
declare
  job uuid;
  part uuid;
  key uuid := gen_random_uuid();
begin
  perform pg_temp.cashier();
  job := public.create_repair_job(jsonb_build_object('kind', 'workshop', 'customer_id', pg_temp.id_of('customer'),
    'device_type', 'Air conditioner', 'problem', 'Not cooling', 'quoted_price', '500',
    'technician_id', 'e6000000-0000-4000-8000-000000000003'), key);
  if public.create_repair_job(jsonb_build_object('kind', 'workshop', 'customer_id', pg_temp.id_of('customer'),
      'device_type', 'Air conditioner', 'problem', 'Not cooling', 'quoted_price', '500',
      'technician_id', 'e6000000-0000-4000-8000-000000000003'), key) <> job then
    raise exception 'Retrying job creation made another job';
  end if;
  if (select inspection_charge from public.repair_jobs where id = job) <> 50 then
    raise exception 'The workshop inspection fee was not filled from settings';
  end if;
  insert into phase6 (name, id) values ('job', job);
  -- Another job nobody assigned tech1 to.
  insert into phase6 (name, id) values ('other_job', public.create_repair_job(jsonb_build_object('kind', 'workshop',
    'customer_id', pg_temp.id_of('customer'), 'device_type', 'Fridge', 'problem', 'Noise'), gen_random_uuid()));

  perform pg_temp.tech1();
  if (select count(*) from public.repair_jobs) <> 1 then raise exception 'A technician sees jobs not assigned to them'; end if;
  if not exists (select from public.customers where id = pg_temp.id_of('customer')) then
    raise exception 'The technician cannot see the customer of their job';
  end if;
  perform pg_temp.expect_error(format('select public.create_repair_job(%L, gen_random_uuid())',
    jsonb_build_object('kind', 'workshop', 'customer_id', pg_temp.id_of('customer'), 'device_type', 'x',
      'problem', 'y')), 'ASH:forbidden');
  part := public.request_repair_part(job, jsonb_build_object('product_id', pg_temp.id_of('part'), 'quantity', 3),
    gen_random_uuid());
  perform pg_temp.expect_error(format('select public.issue_repair_part(%L, null, gen_random_uuid())', part),
    'ASH:forbidden');
  perform pg_temp.tech2();
  perform pg_temp.expect_error(format('select public.request_repair_part(%L, %L, gen_random_uuid())', job,
    jsonb_build_object('product_id', pg_temp.id_of('part'), 'quantity', 1)), 'ASH:forbidden');

  perform pg_temp.cashier();
  perform public.issue_repair_part(part, null, gen_random_uuid());
  if pg_temp.available(pg_temp.id_of('part')) <> 2 then raise exception 'Issue did not take stock at once'; end if;
  insert into phase6 (name, id) values ('job_part', part);

  perform pg_temp.tech1();
  if exists (select from public.repair_part_lots) or exists (select from public.stock_lots) then
    raise exception 'A technician can read part costs';
  end if;
end;
$$;

-- A newer, dearer lot arrives after the issue.
do $$
begin
  perform pg_temp.admin();
  perform public.record_opening_stock(pg_temp.id_of('part'), (select id from public.units where code = 'piece'), 5,
    150, null, null, gen_random_uuid());
end;
$$;

-- Usage can never exceed what was issued. Unused units return only after an
-- authorized employee confirms them, to the lot they came from.
do $$
declare part uuid := pg_temp.id_of('job_part');
begin
  perform pg_temp.tech1();
  perform pg_temp.expect_error(format('select public.record_part_usage(%L, %L, gen_random_uuid())', part,
    jsonb_build_object('consumed', 3, 'return_pending', 1)), 'ASH:exceeds_issued');
  perform public.record_part_usage(part, jsonb_build_object('consumed', 2, 'return_pending', 1), gen_random_uuid());
  if pg_temp.available(pg_temp.id_of('part')) <> 7 then
    raise exception 'Stock came back before the return was confirmed';
  end if;
  perform pg_temp.expect_error(format('select public.confirm_part_return(%L, 1, gen_random_uuid())', part),
    'ASH:forbidden');
  perform pg_temp.cashier();
  perform pg_temp.expect_error(format('select public.confirm_part_return(%L, 2, gen_random_uuid())', part),
    'ASH:exceeds_pending');
  perform public.confirm_part_return(part, 1, gen_random_uuid());
  if pg_temp.available(pg_temp.id_of('part')) <> 8 or pg_temp.lot_available(pg_temp.id_of('old_lot')) <> 3 then
    raise exception 'The return did not go back to the original lot';
  end if;
end;
$$;

-- Deposits: technician cash stays in their custody; InstaPay goes to the
-- company account.
do $$
declare
  job uuid := pg_temp.id_of('job');
  instapay numeric := pg_temp.account('instapay');
  drawer numeric := pg_temp.account('cash');
begin
  perform pg_temp.tech1();
  perform public.record_repair_deposit(job, jsonb_build_object('method', 'cash', 'amount', '200'), gen_random_uuid());
  perform public.record_repair_deposit(job, jsonb_build_object('method', 'instapay', 'amount', '100'),
    gen_random_uuid());
  if public.my_custody_balance() <> 200 then raise exception 'The technician custody balance is wrong'; end if;
  if pg_temp.custody('e6000000-0000-4000-8000-000000000003') <> 200 then
    raise exception 'Technician cash did not enter custody';
  end if;
  if pg_temp.account('instapay') - instapay <> 100 then raise exception 'InstaPay did not reach the company account'; end if;
  if pg_temp.account('cash') <> drawer then raise exception 'Technician cash was counted in the drawer'; end if;
end;
$$;

-- A higher price needs "customer agreed" and a note.
do $$
declare job uuid := pg_temp.id_of('job');
begin
  perform pg_temp.tech1();
  -- 400 labor + 50 inspection + 2 x 120 parts = 690, above the 500 told.
  perform pg_temp.expect_error(format('select public.save_repair_price(%L, %L, gen_random_uuid())', job,
    jsonb_build_object('labor_charge', '400')), 'ASH:needs_customer_approval');
  perform public.save_repair_price(job, jsonb_build_object('labor_charge', '400', 'customer_agreed', true,
    'note', 'Customer agreed by phone'), gen_random_uuid());
  if (select quoted_price from public.repair_jobs where id = job) <> 690
      or pg_temp.job_events(job, 'price_increase') <> 1 then
    raise exception 'The approved increase was not recorded';
  end if;
  perform public.set_repair_status(job, 'under_repair', null, gen_random_uuid());
  perform pg_temp.expect_error(format('select public.set_repair_status(%L, %L, null, gen_random_uuid())', job,
    'cancelled'), 'ASH:forbidden');
  perform public.set_repair_status(job, 'repaired', null, gen_random_uuid());
  if pg_temp.job_events(job, 'status') <> 2 then raise exception 'Status history is missing'; end if;
end;
$$;

-- Mixed invoice: products must be fully paid, deposits apply to the repair,
-- only repair debt is left, and the part cost comes from the issued older lot
-- exactly once.
do $$
declare
  job uuid := pg_temp.id_of('job');
  payload jsonb;
  key uuid := gen_random_uuid();
  invoice uuid;
  saved public.repair_invoices;
  costed record;
begin
  perform pg_temp.cashier();
  payload := jsonb_build_object('products', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('filter'),
    'quantity', 1)), 'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '50')));
  perform pg_temp.expect_error(format('select public.finalize_repair_invoice(%L, %L, gen_random_uuid())', job, payload),
    'ASH:products_not_paid');
  payload := jsonb_set(payload, '{payments}', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '100')));
  invoice := public.finalize_repair_invoice(job, payload, key);
  if public.finalize_repair_invoice(job, payload, key) <> invoice then
    raise exception 'Retrying the invoice made another one';
  end if;
  select * into saved from public.repair_invoices where id = invoice;
  -- Products 80, repair 690, total 770; deposits 300 and cash 100 leave 370.
  if saved.products_total <> 80 or saved.repair_total <> 690 or saved.total <> 770 then
    raise exception 'Invoice totals are wrong: %', to_jsonb(saved);
  end if;
  if pg_temp.balance(invoice) <> 370 then raise exception 'Balance is %, expected 370', pg_temp.balance(invoice); end if;
  if pg_temp.balance(invoice) > saved.repair_total then raise exception 'Debt is on the products'; end if;
  select * into costed from pg_temp.part_cost(pg_temp.id_of('job_part'));
  if costed.rows <> 1 or costed.quantity <> 2 or costed.cost <> 200 then
    raise exception 'Part cost did not use the issued older lot: %', to_jsonb(costed);
  end if;
  perform pg_temp.expect_error(format('select public.record_part_usage(%L, %L, gen_random_uuid())',
    pg_temp.id_of('job_part'), jsonb_build_object('consumed', 1)), 'ASH:part_invoiced');
  insert into phase6 (name, id) values ('invoice', invoice);
end;
$$;

-- Debt collection, delivery with money owed, then reopening.
do $$
declare
  job uuid := pg_temp.id_of('job');
  invoice uuid := pg_temp.id_of('invoice');
  original public.repair_invoices;
  second uuid;
begin
  perform pg_temp.cashier();
  perform pg_temp.expect_error(format('select public.collect_repair_debt(%L, %L, gen_random_uuid())', invoice,
    jsonb_build_object('method', 'cash', 'amount', '400')), 'ASH:overpaid');
  perform public.collect_repair_debt(invoice, jsonb_build_object('method', 'instapay', 'amount', '170'),
    gen_random_uuid());
  if pg_temp.balance(invoice) <> 200 then raise exception 'Partial payment did not reduce the balance'; end if;
  perform public.deliver_repair(job, null, gen_random_uuid());
  if pg_temp.job_events(job, 'delivered_with_debt') <> 1 then raise exception 'Delivery with debt was not logged'; end if;
  if (select balance from public.customer_debts() where customer_id = pg_temp.id_of('customer')) <> 200 then
    raise exception 'Customer debt is wrong';
  end if;
  select * into original from public.repair_invoices where id = invoice;

  perform public.reopen_repair(job, 'Same problem again', gen_random_uuid());
  perform pg_temp.tech1();
  perform public.set_repair_status(job, 'under_repair', null, gen_random_uuid());
  perform public.save_repair_price(job, jsonb_build_object('labor_charge', '100'), gen_random_uuid());
  perform public.set_repair_status(job, 'repaired', null, gen_random_uuid());
  perform pg_temp.cashier();
  second := public.finalize_repair_invoice(job, jsonb_build_object('payments',
    jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '100'))), gen_random_uuid());
  if second = invoice or (select total from public.repair_invoices where id = second) <> 100 then
    raise exception 'Reopened charges were not invoiced separately';
  end if;
  if to_jsonb(original) <> (select to_jsonb(i) from public.repair_invoices as i where i.id = invoice)
      or pg_temp.balance(invoice) <> 200 then
    raise exception 'Reopening changed the original invoice';
  end if;
  if (select rows from pg_temp.part_cost(pg_temp.id_of('job_part'))) <> 1 then
    raise exception 'Part cost was recognized twice';
  end if;
end;
$$;

-- Home visit: booked with a time window, rescheduled, moved to the workshop
-- with its history and deposit kept. Then a cancelled job's deposit is
-- refunded by the administrator only.
do $$
declare
  home uuid;
  workshop uuid;
  invoice uuid;
  refund_job uuid;
begin
  perform pg_temp.cashier();
  home := public.create_repair_job(jsonb_build_object('kind', 'home', 'customer_id', pg_temp.id_of('customer'),
    'address_id', (select id from public.customer_addresses where customer_id = pg_temp.id_of('customer') limit 1),
    'device_type', 'Washing machine', 'problem', 'Leaks', 'appointment_date', '2026-12-20',
    'window_start', '10:00', 'window_end', '14:00', 'technician_id', 'e6000000-0000-4000-8000-000000000003'),
    gen_random_uuid());
  if (select inspection_charge from public.repair_jobs where id = home) <> 150 then
    raise exception 'The home inspection fee was not filled from settings';
  end if;
  perform pg_temp.expect_error(format('select public.reschedule_home_visit(%L, %L, %L, %L, null, gen_random_uuid())',
    home, '2026-12-21', '12:00', '16:00'), 'ASH:reason_required');
  perform public.reschedule_home_visit(home, '2026-12-21', '12:00', '16:00', 'Customer away', gen_random_uuid());
  perform pg_temp.tech1();
  perform public.set_repair_status(home, 'in_progress', null, gen_random_uuid());
  perform public.record_repair_deposit(home, jsonb_build_object('method', 'cash', 'amount', '50'), gen_random_uuid());
  workshop := public.transfer_to_workshop(home, 'Needs the workshop', gen_random_uuid());
  if (select status from public.repair_jobs where id = home) <> 'completed'
      or pg_temp.job_events(home, 'rescheduled') <> 1 or pg_temp.job_events(home, 'status') <> 1 then
    raise exception 'Home visit history was not kept';
  end if;
  if (select origin_job_id from public.repair_jobs where id = workshop) <> home
      or (select inspection_charge from public.repair_jobs where id = workshop) <> 150 then
    raise exception 'The workshop job lost its link or charges';
  end if;
  perform public.set_repair_status(workshop, 'under_repair', null, gen_random_uuid());
  perform public.set_repair_status(workshop, 'not_repaired', 'Board burnt', gen_random_uuid());
  perform pg_temp.cashier();
  invoice := public.finalize_repair_invoice(workshop, '{}'::jsonb, gen_random_uuid());
  -- 150 inspection less the 50 deposit taken on the home visit.
  if pg_temp.balance(invoice) <> 100 then raise exception 'The home deposit did not apply to the workshop invoice'; end if;

  refund_job := public.create_repair_job(jsonb_build_object('kind', 'workshop', 'customer_id', pg_temp.id_of('customer'),
    'device_type', 'Microwave', 'problem', 'No power'), gen_random_uuid());
  perform public.record_repair_deposit(refund_job, jsonb_build_object('method', 'cash', 'amount', '80'),
    gen_random_uuid());
  perform public.set_repair_status(refund_job, 'cancelled', 'Customer changed mind', gen_random_uuid());
  perform pg_temp.expect_error(format('select public.refund_repair_deposit(%L, %L, gen_random_uuid())', refund_job,
    jsonb_build_object('method', 'cash', 'amount', '80', 'note', 'x')), 'ASH:forbidden');
  perform pg_temp.admin();
  perform pg_temp.expect_error(format('select public.refund_repair_deposit(%L, %L, gen_random_uuid())', refund_job,
    jsonb_build_object('method', 'cash', 'amount', '90', 'note', 'Too much')), 'ASH:refund_exceeds_deposit');
  perform public.refund_repair_deposit(refund_job, jsonb_build_object('method', 'cash', 'amount', '60',
    'note', 'Kept 20 for the check'), gen_random_uuid());
end;
$$;

-- Missing parts: a reason is required, nothing is deducted automatically,
-- and the administrator settles them. Parts go only to assigned technicians.
do $$
declare
  job uuid := pg_temp.id_of('other_job');
  part uuid;
begin
  perform pg_temp.cashier();
  perform pg_temp.expect_error(format('select public.request_repair_part(%L, %L, gen_random_uuid())', job,
    jsonb_build_object('product_id', pg_temp.id_of('part'), 'quantity', 1,
      'technician_id', 'e6000000-0000-4000-8000-000000000004')), 'ASH:not_assigned');
  perform public.assign_technician(job, 'e6000000-0000-4000-8000-000000000004', 'main', gen_random_uuid());
  part := public.request_repair_part(job, jsonb_build_object('product_id', pg_temp.id_of('part'), 'quantity', 2,
    'technician_id', 'e6000000-0000-4000-8000-000000000004'), gen_random_uuid());
  perform public.issue_repair_part(part, null, gen_random_uuid());
  perform pg_temp.tech2();
  perform pg_temp.expect_error(format('select public.record_part_usage(%L, %L, gen_random_uuid())', part,
    jsonb_build_object('missing', 1)), 'ASH:reason_required');
  perform public.record_part_usage(part, jsonb_build_object('missing', 1, 'missing_reason', 'Lost on the roof'),
    gen_random_uuid());
  perform public.reject_assignment(job, 'Too busy');
  perform pg_temp.admin();
  if (select main_technician_id from public.repair_jobs where id = job) is not null then
    raise exception 'Rejection left the technician on the job';
  end if;
  perform public.settle_missing_part(part, 'Agreed the technician pays half');
  if (select missing_settled_at from public.repair_parts where id = part) is null then
    raise exception 'Missing part was not settled';
  end if;
end;
$$;

reset role;

-- Ledger checks: lots match movements; consumed parts are costed exactly
-- once; no part ever used or returned more than it was issued; repair money
-- matches repair fund movements.
do $$
begin
  if exists (
    select from public.stock_lots as lot
    left join lateral (
      select coalesce(sum(quantity) filter (where bucket = 'available'), 0) as available
      from public.inventory_movements where lot_id = lot.id
    ) as ledger on true
    where ledger.available <> lot.quantity_available
  ) then raise exception 'Lot balances do not match the movement ledger';
  end if;
  if exists (select from public.repair_parts as part where part.invoice_id is not null
      and part.consumed <> (select coalesce(sum(cost.quantity), 0) from public.repair_invoice_costs as cost
        join public.repair_invoice_lines as line on line.id = cost.line_id where line.part_id = part.id)) then
    raise exception 'Consumed parts and recognized cost disagree';
  end if;
  if exists (select from public.repair_parts
      where consumed + returned + return_pending + damaged + missing > quantity_issued) then
    raise exception 'A part was accounted for more than it was issued';
  end if;
  if (select coalesce(sum(amount), 0) from public.fund_movements where kind like 'repair_%')
      <> (select coalesce(sum(case kind when 'refund' then -amount else amount end), 0) from public.repair_payments) then
    raise exception 'Repair money does not reconcile with fund movements';
  end if;
  if exists (select from public.repair_invoices as invoice where invoice.total <>
      (select coalesce(sum(amount), 0) from public.repair_invoice_lines where invoice_id = invoice.id) - invoice.discount) then
    raise exception 'Invoice lines do not add up';
  end if;
end;
$$;

rollback;
select 'phase_6_maintenance passed' as result;
