-- Phase 8 acceptance checks. Run against the isolated development project
-- after the Phase 2 to 8 migrations. Every fixture is rolled back.
begin;

insert into auth.users (id, email)
select 'e8000000-0000-4000-8000-000000000001', 'admin@phase8-test.invalid'
where not exists (select from public.employees where role = 'admin');
update auth.users set raw_app_meta_data =
  '{"ash_employee":{"display_name":"Test administrator","role":"admin"}}'
where id = 'e8000000-0000-4000-8000-000000000001';
set constraints auth.ash_provision_employee immediate;
select set_config('ash_test.admin_id', (select id::text from public.employees where role = 'admin'), true);
insert into auth.users (id, email, raw_app_meta_data) values
  ('e8000000-0000-4000-8000-000000000002', 'cashier@phase8-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Phase8 cashier',
      'role', 'cashier', 'actor_id', current_setting('ash_test.admin_id')))),
  ('e8000000-0000-4000-8000-000000000003', 'tech@phase8-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Phase8 tech',
      'role', 'technician', 'actor_id', current_setting('ash_test.admin_id'))));

create temporary table phase8 (name text primary key, id uuid, amount numeric, info jsonb) on commit drop;
grant all on phase8 to authenticated;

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
  $$ select pg_temp.as_employee('e8000000-0000-4000-8000-000000000002'); $$;
create function pg_temp.tech() returns void language sql as
  $$ select pg_temp.as_employee('e8000000-0000-4000-8000-000000000003'); $$;
create function pg_temp.admin() returns void language sql as
  $$ select pg_temp.as_employee(current_setting('ash_test.admin_id')); $$;
create function pg_temp.id_of(target text) returns uuid language sql as
  $$ select id from phase8 where name = target $$;
create function pg_temp.remember(target text, value uuid) returns void language sql as
  $$ insert into phase8 (name, id) values (target, value) $$;
create function pg_temp.today() returns date language sql as
  $$ select (now() at time zone 'Africa/Cairo')::date $$;
-- Owner reads, not through the employee's access.
create function pg_temp.available(target uuid) returns numeric language sql security definer as
  $$ select coalesce(sum(quantity_available), 0) from public.stock_lots where product_id = target $$;
create function pg_temp.notes(who uuid, note_kind text, rec text) returns bigint language sql security definer as
  $$ select count(*) from public.notifications where recipient_id = who and kind = note_kind
       and (rec is null or record_id = rec) $$;
create function pg_temp.read_all(who uuid) returns void language sql security definer as
  $$ update public.notifications set read_at = now() where recipient_id = who and read_at is null $$;
create function pg_temp.set_created(target uuid, instant timestamptz) returns void language sql security definer as
  $$ update public.sales_invoices set created_at = instant where id = target;
     update public.commission_earnings set earned_at = instant where source_id = target $$;
-- Sums of a report's rows for one key.
create function pg_temp.total(rows jsonb, field text) returns numeric language sql as
  $$ select coalesce(sum((row ->> field)::numeric), 0) from jsonb_array_elements(rows) as row $$;
create function pg_temp.money(day date) returns jsonb language sql as $$
  select jsonb_build_object(
    'revenue', pg_temp.total(public.report('net_profit', day, day, '{}'), 'revenue'),
    'costs', pg_temp.total(public.report('net_profit', day, day, '{}'), 'costs'),
    'gross', pg_temp.total(public.report('net_profit', day, day, '{}'), 'gross_profit'),
    'commissions', pg_temp.total(public.report('net_profit', day, day, '{}'), 'commissions'),
    'other_expenses', pg_temp.total(public.report('net_profit', day, day, '{}'), 'other_expenses'),
    'net', pg_temp.total(public.report('net_profit', day, day, '{}'), 'net_profit'),
    'sales_cost', pg_temp.total(public.report('gross_profit', day, day, '{}'), 'sales_cost'),
    'repair_cost', pg_temp.total(public.report('gross_profit', day, day, '{}'), 'repair_cost'),
    'repair_expenses', pg_temp.total(public.report('gross_profit', day, day, '{}'), 'repair_expenses'),
    'dashboard', public.dashboard(day, day)) $$;
create function pg_temp.delta(before jsonb, after jsonb, field text) returns numeric language sql as
  $$ select (after ->> field)::numeric - (before ->> field)::numeric $$;

set local role authenticated;

-- Fixtures: items, plans, a customer and an open cashier shift.
select pg_temp.admin();
do $$
declare
  piece smallint := (select id from public.units where code = 'piece');
  retail smallint := (select id from public.price_lists where code = 'retail');
begin
  insert into phase8 (name, amount) values ('retail', retail), ('piece', piece);
  perform pg_temp.remember('widget', public.save_product(jsonb_build_object('name', 'Phase8 widget',
    'base_unit_id', piece, 'prices', jsonb_build_object(retail::text, 100))));
  perform pg_temp.remember('part', public.save_product(jsonb_build_object('name', 'Phase8 part',
    'base_unit_id', piece, 'prices', jsonb_build_object(retail::text, 120))));
  perform pg_temp.remember('midnight', public.save_product(jsonb_build_object('name', 'Phase8 midnight',
    'base_unit_id', piece, 'prices', jsonb_build_object(retail::text, 10))));
  perform pg_temp.remember('low', public.save_product(jsonb_build_object('name', 'Phase8 low',
    'base_unit_id', piece, 'low_stock_threshold', 2, 'prices', jsonb_build_object(retail::text, 10))));
  perform pg_temp.remember('wanted', public.save_product(jsonb_build_object('name', 'Phase8 wanted',
    'base_unit_id', piece, 'prices', jsonb_build_object(retail::text, 10))));
  perform public.record_opening_stock(pg_temp.id_of('widget'), piece, 10, 40, null, null, gen_random_uuid());
  perform public.record_opening_stock(pg_temp.id_of('part'), piece, 5, 50, null, null, gen_random_uuid());
  perform public.record_opening_stock(pg_temp.id_of('midnight'), piece, 10, 4, null, null, gen_random_uuid());
  perform public.record_opening_stock(pg_temp.id_of('low'), piece, 5, 5, null, null, gen_random_uuid());
  perform public.save_maintenance_settings(0, 0);
  perform pg_temp.remember('supplier', public.save_supplier('{"name":"Phase8 supplier","phone":"01000008001"}'));
  perform public.save_compensation_plan('e8000000-0000-4000-8000-000000000002',
    jsonb_build_object('pay_type', 'commission', 'commission_percent', 2));
  perform public.save_compensation_plan('e8000000-0000-4000-8000-000000000003',
    jsonb_build_object('pay_type', 'commission', 'commission_percent', 10));

  perform pg_temp.cashier();
  perform pg_temp.remember('customer', public.save_customer(jsonb_build_object('name', 'Phase8 Customer',
    'phone', '01000008002')));
  perform public.open_shift(0, gen_random_uuid());
end;
$$;

-- Acceptance 1: trace profit to revenue, original costs and expenses. A debt
-- collection changes funds and receivables, never revenue.
do $$
declare
  day date := pg_temp.today();
  before jsonb;
  after jsonb;
  collected jsonb;
  retail numeric := (select amount from phase8 where name = 'retail');
  invoice uuid;
  job uuid;
  part uuid;
  repair uuid;
begin
  perform pg_temp.admin();
  before := pg_temp.money(day);

  -- Sale: 2 x 100, cost 2 x 40. One comes back unharmed: refund 100, cost 40 back.
  perform pg_temp.cashier();
  invoice := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('widget'), 'quantity', 2)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '200'))), gen_random_uuid());
  perform public.create_sales_return(invoice, jsonb_build_object('lines', jsonb_build_array(
    jsonb_build_object('line_id', (select id from public.sales_invoice_lines where invoice_id = invoice),
      'quantity', 1, 'condition', 'good'))), gen_random_uuid());
  perform pg_temp.remember('sale', invoice);

  -- Repair: labor 300 and one part sold at 120 (lot cost 50); 200 paid now.
  job := public.create_repair_job(jsonb_build_object('kind', 'workshop', 'customer_id', pg_temp.id_of('customer'),
    'device_type', 'Fridge', 'problem', 'Warm', 'technician_id', 'e8000000-0000-4000-8000-000000000003'),
    gen_random_uuid());
  perform pg_temp.remember('job', job);
  perform pg_temp.tech();
  part := public.request_repair_part(job, jsonb_build_object('product_id', pg_temp.id_of('part'), 'quantity', 1),
    gen_random_uuid());
  perform pg_temp.remember('job_part', part);
  perform pg_temp.cashier();
  perform public.issue_repair_part(part, null, gen_random_uuid());
  perform pg_temp.tech();
  perform public.record_part_usage(part, jsonb_build_object('consumed', 1, 'unit_price', '120'), gen_random_uuid());
  perform public.save_repair_price(job, jsonb_build_object('labor_charge', '300'), gen_random_uuid());
  perform public.set_repair_status(job, 'under_repair', null, gen_random_uuid());
  perform public.set_repair_status(job, 'repaired', null, gen_random_uuid());
  perform pg_temp.cashier();
  repair := public.finalize_repair_invoice(job, jsonb_build_object('payments',
    jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '200'))), gen_random_uuid());
  if (select total from public.repair_invoices where id = repair) <> 420 then
    raise exception 'Setup: repair invoice should be 420, got %', (select total from public.repair_invoices where id = repair);
  end if;
  perform pg_temp.remember('repair', repair);

  -- Expenses: 20 on the repair job (direct cost), 30 general.
  perform public.record_expense(jsonb_build_object('amount', '20', 'description', 'Gas refill', 'method', 'cash',
    'job_id', job), gen_random_uuid());
  perform public.record_expense(jsonb_build_object('amount', '30', 'description', 'Tea', 'method', 'cash'),
    gen_random_uuid());

  perform pg_temp.admin();
  after := pg_temp.money(day);
  -- Revenue 200 - 100 + 420; costs (80 - 40) + 50; gross 520 - 90 - 20;
  -- commission 2% of 200 (the repair is not fully paid yet); net 410 - 4 - 30.
  if pg_temp.delta(before, after, 'revenue') <> 520 then
    raise exception 'Revenue rose by %, expected 520', pg_temp.delta(before, after, 'revenue');
  end if;
  if pg_temp.delta(before, after, 'sales_cost') <> 40 or pg_temp.delta(before, after, 'repair_cost') <> 50 then
    raise exception 'Costs are wrong: sales %, repair %', pg_temp.delta(before, after, 'sales_cost'),
      pg_temp.delta(before, after, 'repair_cost');
  end if;
  if pg_temp.delta(before, after, 'repair_expenses') <> 20 or pg_temp.delta(before, after, 'other_expenses') <> 30 then
    raise exception 'Expenses were not split between the job and the shop';
  end if;
  if pg_temp.delta(before, after, 'gross') <> 410 or pg_temp.delta(before, after, 'commissions') <> 4
      or pg_temp.delta(before, after, 'net') <> 376 then
    raise exception 'Profit trace is wrong: gross %, commissions %, net %', pg_temp.delta(before, after, 'gross'),
      pg_temp.delta(before, after, 'commissions'), pg_temp.delta(before, after, 'net');
  end if;
  -- The dashboard shows the same figures as the reports.
  if (after -> 'dashboard' ->> 'net_profit')::numeric <> (after ->> 'net')::numeric
      or (after -> 'dashboard' ->> 'revenue')::numeric <> (after ->> 'revenue')::numeric
      or (after -> 'dashboard' ->> 'gross_profit')::numeric <> (after ->> 'gross')::numeric then
    raise exception 'Dashboard and reports disagree: %', after;
  end if;
  -- Net profit is exactly revenue minus costs, job expenses, commission and other expenses.
  if (after ->> 'net')::numeric <> (after ->> 'revenue')::numeric - (after ->> 'costs')::numeric
      - (after ->> 'repair_expenses')::numeric - (after ->> 'commissions')::numeric
      - (after ->> 'other_expenses')::numeric then
    raise exception 'Net profit does not trace to its parts';
  end if;

  -- Collect the 220 still owed: funds up, receivables down, revenue unchanged;
  -- the repair is now fully paid, so the technician earns 10% of 300.
  perform pg_temp.cashier();
  perform public.collect_repair_debt(repair, jsonb_build_object('method', 'cash', 'amount', '220'), gen_random_uuid());
  perform pg_temp.admin();
  collected := pg_temp.money(day);
  if pg_temp.delta(after, collected, 'revenue') <> 0 then raise exception 'A debt collection changed revenue'; end if;
  if (collected -> 'dashboard' ->> 'balance')::numeric - (after -> 'dashboard' ->> 'balance')::numeric <> 220 then
    raise exception 'A debt collection did not add 220 to funds';
  end if;
  if (after -> 'dashboard' ->> 'receivables')::numeric - (collected -> 'dashboard' ->> 'receivables')::numeric <> 220 then
    raise exception 'A debt collection did not reduce receivables by 220';
  end if;
  if (collected -> 'dashboard' -> 'summary' ->> 'debt_collected')::numeric
      - (after -> 'dashboard' -> 'summary' ->> 'debt_collected')::numeric <> 220 then
    raise exception 'The daily summary missed the debt collection';
  end if;
  if pg_temp.delta(after, collected, 'commissions') <> 30 or pg_temp.delta(after, collected, 'net') <> -30 then
    raise exception 'Technician commission on the paid repair should be 30';
  end if;
end;
$$;

-- Acceptance 2: totals across Cairo midnight. 23:55 and 00:05 Cairo time are
-- different days (Cairo is UTC+2 in January).
do $$
declare
  retail numeric := (select amount from phase8 where name = 'retail');
  late uuid;
  early uuid;
  rows jsonb;
begin
  perform pg_temp.cashier();
  late := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('midnight'), 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '10'))), gen_random_uuid());
  early := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('midnight'), 'quantity', 3)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '30'))), gen_random_uuid());
  perform pg_temp.set_created(late, '2020-01-15 21:55:00+00');
  perform pg_temp.set_created(early, '2020-01-15 22:05:00+00');
  perform pg_temp.admin();
  rows := public.report('sales', '2020-01-15', '2020-01-15', '{}');
  if jsonb_array_length(rows) <> 1 or pg_temp.total(rows, 'total') <> 10 then
    raise exception '23:55 Cairo should be the only sale on 15 January: %', rows;
  end if;
  rows := public.report('sales', '2020-01-16', '2020-01-16', '{}');
  if jsonb_array_length(rows) <> 1 or pg_temp.total(rows, 'total') <> 30 then
    raise exception '00:05 Cairo should be the only sale on 16 January: %', rows;
  end if;
  if pg_temp.total(public.report('revenue', '2020-01-15', '2020-01-16', '{}'), 'revenue') <> 40
      or (public.report('revenue', '2020-01-15', '2020-01-16', '{}') -> 0 ->> 'revenue')::numeric <> 10
      or (public.report('revenue', '2020-01-15', '2020-01-16', '{}') -> 1 ->> 'revenue')::numeric <> 30 then
    raise exception 'Daily revenue split across midnight is wrong';
  end if;
  if (public.dashboard('2020-01-16', '2020-01-16') ->> 'revenue')::numeric <> 30
      or (public.dashboard('2020-01-15', '2020-01-15') -> 'summary' ->> 'sales_count')::numeric <> 1 then
    raise exception 'The dashboard does not use Cairo days';
  end if;
  -- Costs of the two sales follow the same days: 4 and 12.
  if pg_temp.total(public.report('gross_profit', '2020-01-15', '2020-01-15', '{}'), 'sales_cost') <> 4
      or pg_temp.total(public.report('gross_profit', '2020-01-16', '2020-01-16', '{}'), 'sales_cost') <> 12 then
    raise exception 'Sales cost split across midnight is wrong';
  end if;
  perform pg_temp.expect_error($s$select public.report('sales', '2020-01-16', '2020-01-15', '{}')$s$,
    'ASH:invalid_range');
end;
$$;

-- Acceptance 3: restocking a requested product sends one notification per
-- cashier, and the request reserves no stock.
do $$
declare
  wanted uuid := pg_temp.id_of('wanted');
  cashier uuid := 'e8000000-0000-4000-8000-000000000002';
  request uuid;
  line jsonb := jsonb_build_array(jsonb_build_object('product_id', wanted, 'quantity', 3, 'unit_price', 6));
begin
  perform pg_temp.cashier();
  request := public.save_product_request(jsonb_build_object('customer_id', pg_temp.id_of('customer'),
    'product_id', wanted, 'quantity', 2));
  if pg_temp.notes(cashier, 'product_available', request::text) <> 0 then
    raise exception 'A request for a missing item announced stock';
  end if;
  perform pg_temp.admin();
  perform public.confirm_purchase(jsonb_build_object('supplier_id', pg_temp.id_of('supplier'), 'lines', line),
    gen_random_uuid());
  if pg_temp.notes(cashier, 'product_available', request::text) <> 1 then
    raise exception 'Restocking sent % notifications, expected 1', pg_temp.notes(cashier, 'product_available', request::text);
  end if;
  if pg_temp.notes('e8000000-0000-4000-8000-000000000003', 'product_available', request::text) <> 0 then
    raise exception 'A technician was told about a product request';
  end if;
  if pg_temp.available(wanted) <> 3 then raise exception 'The request reserved stock'; end if;
  -- A second delivery while the first is unread, and after it is read: nothing new.
  perform public.confirm_purchase(jsonb_build_object('supplier_id', pg_temp.id_of('supplier'), 'lines', line),
    gen_random_uuid());
  perform pg_temp.read_all(cashier);
  perform public.confirm_purchase(jsonb_build_object('supplier_id', pg_temp.id_of('supplier'), 'lines', line),
    gen_random_uuid());
  if pg_temp.notes(cashier, 'product_available', request::text) <> 1 then
    raise exception 'More restocks re-sent the arrival';
  end if;
  -- The cashier reads only their own notifications.
  perform pg_temp.cashier();
  if (select count(*) from public.notifications where kind = 'product_available' and record_id = request::text) <> 1
      or exists (select from public.notifications where recipient_id <> auth.uid()) then
    raise exception 'The cashier sees other people''s notifications';
  end if;
end;
$$;

-- Low stock: once per drop. Cost increase: only above the setting.
do $$
declare
  low uuid := pg_temp.id_of('low');
  admin uuid := current_setting('ash_test.admin_id')::uuid;
  retail numeric := (select amount from phase8 where name = 'retail');
  piece smallint := (select amount from phase8 where name = 'piece');
  sale jsonb;
begin
  sale := jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', low, 'quantity', 3)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '30')));
  perform pg_temp.cashier();
  perform public.checkout_sale(sale, gen_random_uuid()); -- 5 -> 2: at the threshold
  if pg_temp.notes(admin, 'low_stock', low::text) <> 1 then raise exception 'Low stock was not announced'; end if;
  if pg_temp.notes('e8000000-0000-4000-8000-000000000002', 'low_stock', low::text) <> 0 then
    raise exception 'A cashier was told about low stock';
  end if;
  perform pg_temp.read_all(admin);
  perform public.checkout_sale(jsonb_set(jsonb_set(sale, '{lines,0,quantity}', '1'), '{payments,0,amount}', '"10"'),
    gen_random_uuid()); -- 2 -> 1: same drop
  if pg_temp.notes(admin, 'low_stock', low::text) <> 1 then raise exception 'The same drop was announced twice'; end if;
  perform pg_temp.admin();
  perform public.record_opening_stock(low, piece, 4, 5, null, null, gen_random_uuid()); -- 1 -> 5: restocked
  perform pg_temp.cashier();
  perform public.checkout_sale(sale, gen_random_uuid()); -- 5 -> 2: a new drop
  if pg_temp.notes(admin, 'low_stock', low::text) <> 2 then raise exception 'A new drop was not announced'; end if;

  -- Widget lots cost 40. 41 is within 5%; 50 is 25% above.
  perform pg_temp.admin();
  perform public.confirm_purchase(jsonb_build_object('supplier_id', pg_temp.id_of('supplier'), 'lines',
    jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('widget'), 'quantity', 1, 'unit_price', 41))),
    gen_random_uuid());
  if (select count(*) from public.notifications where kind = 'cost_increase'
      and detail ->> 'product' = 'Phase8 widget') <> 0 then
    raise exception 'A 2.5%% increase was announced';
  end if;
  perform public.confirm_purchase(jsonb_build_object('supplier_id', pg_temp.id_of('supplier'), 'lines',
    jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('widget'), 'quantity', 1, 'unit_price', 50))),
    gen_random_uuid());
  if (select count(*) from public.notifications where kind = 'cost_increase'
      and detail ->> 'product' = 'Phase8 widget' and recipient_id = admin) <> 1 then
    raise exception 'A 22%% increase was not announced exactly once';
  end if;
  perform pg_temp.expect_error('select public.save_cost_alert_percent(-1)', 'ASH:invalid_percent');
  perform public.save_cost_alert_percent(30);
  perform public.confirm_purchase(jsonb_build_object('supplier_id', pg_temp.id_of('supplier'), 'lines',
    jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('widget'), 'quantity', 1, 'unit_price', 60))),
    gen_random_uuid());
  if (select count(*) from public.notifications where kind = 'cost_increase'
      and detail ->> 'product' = 'Phase8 widget' and recipient_id = admin) <> 1 then
    raise exception 'A 20%% increase was announced with a 30%% setting';
  end if;
  perform pg_temp.cashier();
  perform pg_temp.expect_error('select public.save_cost_alert_percent(10)', 'ASH:forbidden');
end;
$$;

-- Maintenance and custody notifications reach the right people, and each
-- person can mark theirs read.
do $$
declare
  admin uuid := current_setting('ash_test.admin_id')::uuid;
  cashier uuid := 'e8000000-0000-4000-8000-000000000002';
  tech uuid := 'e8000000-0000-4000-8000-000000000003';
  job uuid := pg_temp.id_of('job');
  other uuid;
  handover uuid;
  note_id bigint;
  destination text;
begin
  -- Earlier steps: the technician was assigned, their part request reached the
  -- cashier, the issue reached the technician, the repaired job reached billing.
  if pg_temp.notes(tech, 'job_assigned', null) < 1 or pg_temp.notes(cashier, 'part_requested', null) < 1
      or pg_temp.notes(tech, 'part_issued', pg_temp.id_of('job_part')::text) <> 1
      or pg_temp.notes(cashier, 'repair_ready', job::text) <> 1 then
    raise exception 'Maintenance notifications are missing';
  end if;
  if pg_temp.notes(tech, 'repair_ready', job::text) <> 0 then raise exception 'The technician was told about their own update'; end if;

  -- A rejected assignment reaches whoever assigns jobs.
  perform pg_temp.cashier();
  other := public.create_repair_job(jsonb_build_object('kind', 'workshop', 'customer_id', pg_temp.id_of('customer'),
    'device_type', 'Oven', 'problem', 'Cold', 'technician_id', tech), gen_random_uuid());
  perform pg_temp.tech();
  perform public.record_repair_deposit(other, jsonb_build_object('method', 'cash', 'amount', '100'), gen_random_uuid());
  perform public.reject_assignment(other, 'Not my speciality');
  if pg_temp.notes(cashier, 'assignment_rejected', null) <> 1 then raise exception 'The rejection did not reach the cashier'; end if;

  -- A short cash handover: the technician hears it was confirmed and the
  -- administrator is asked to review the difference.
  handover := public.start_custody_handover(100, null, gen_random_uuid());
  perform pg_temp.cashier();
  perform public.confirm_custody_handover(handover, 80, 'Short', gen_random_uuid());
  if pg_temp.notes(tech, 'handover_confirmed', handover::text) <> 1
      or pg_temp.notes(admin, 'custody_review', handover::text) <> 1 then
    raise exception 'Handover notifications are missing';
  end if;

  -- A new complaint reaches the administrator.
  perform public.create_complaint(jsonb_build_object('customer_id', pg_temp.id_of('customer'), 'details', 'Late'));
  if pg_temp.notes(admin, 'new_complaint', null) < 1 then raise exception 'The complaint was not announced'; end if;

  -- A count line differing from stock reaches the administrator once.
  perform pg_temp.admin();
  perform pg_temp.remember('count', public.start_inventory_count('partial', array[pg_temp.id_of('widget')], null));
  perform public.record_count(pg_temp.id_of('count'), pg_temp.id_of('widget'),
    (select amount from phase8 where name = 'piece')::smallint, 1);
  perform public.record_count(pg_temp.id_of('count'), pg_temp.id_of('widget'),
    (select amount from phase8 where name = 'piece')::smallint, 2);
  if pg_temp.notes(admin, 'count_difference', pg_temp.id_of('count')::text) <> 1 then
    raise exception 'The count difference was not announced exactly once';
  end if;

  -- Opening a notification marks it read and returns its page; then all.
  perform pg_temp.tech();
  note_id := (select id from public.notifications where kind = 'handover_confirmed' and record_id = handover::text);
  destination := public.open_notification(note_id);
  if destination <> '/workspace/tasks' or (select read_at from public.notifications where id = note_id) is null then
    raise exception 'Opening a notification did not mark it read';
  end if;
  perform pg_temp.cashier();
  perform pg_temp.expect_error(format('select public.open_notification(%s)', note_id), 'ASH:not_found');
  perform public.mark_notifications_read();
  if exists (select from public.notifications where read_at is null) then
    raise exception 'Mark all read left unread notifications';
  end if;
end;
$$;

-- Permissions: reports are the administrator's by default; a granted report
-- still hides cost and profit, on screen and in exports (the same rows).
do $$
declare
  cashier uuid := 'e8000000-0000-4000-8000-000000000002';
  day date := pg_temp.today();
  rows jsonb;
begin
  perform pg_temp.cashier();
  perform pg_temp.expect_error(format('select public.report(%L, %L, %L, %L)', 'sales', day, day, '{}'), 'ASH:forbidden');
  perform pg_temp.expect_error(format('select public.dashboard(%L, %L)', day, day), 'ASH:forbidden');
  perform pg_temp.expect_error('select public.report_filters()', 'ASH:forbidden');
  perform pg_temp.tech();
  perform pg_temp.expect_error(format('select public.report(%L, %L, %L, %L)', 'custody', day, day, '{}'), 'ASH:forbidden');

  perform pg_temp.admin();
  rows := public.report('sales', day, day, '{}');
  if not exists (select from jsonb_array_elements(rows) as row where row ->> 'id' = pg_temp.id_of('sale')::text
      and (row ->> 'cost')::numeric = 80 and (row ->> 'profit')::numeric = 120) then
    raise exception 'The administrator does not see the sale cost and profit: %', rows;
  end if;
  perform public.set_employee_override(cashier, 'reports.sales', true);
  perform public.set_employee_override(cashier, 'reports.gross_profit', true);
  perform public.set_employee_override(cashier, 'reports.inventory', true);

  perform pg_temp.cashier();
  rows := public.report('sales', day, day, '{}');
  if not exists (select from jsonb_array_elements(rows) as row where row ->> 'id' = pg_temp.id_of('sale')::text) then
    raise exception 'A granted report is empty';
  end if;
  if exists (select from jsonb_array_elements(rows) as row
      where row ->> 'cost' is not null or row ->> 'profit' is not null) then
    raise exception 'A cashier without cost permission sees costs or profit';
  end if;
  if exists (select from jsonb_array_elements(public.report('inventory', day, day, '{}')) as row
      where row ->> 'stock_value' is not null) then
    raise exception 'A cashier sees stock value';
  end if;
  perform pg_temp.expect_error(format('select public.report(%L, %L, %L, %L)', 'gross_profit', day, day, '{}'),
    'ASH:forbidden');
  perform pg_temp.expect_error(format('select public.report(%L, %L, %L, %L)', 'net_profit', day, day, '{}'),
    'ASH:forbidden');
  perform pg_temp.expect_error(format('select public.report(%L, %L, %L, %L)', 'nonsense', day, day, '{}'),
    'ASH:not_found');
  perform pg_temp.expect_error(format('select public.report(%L, %L, %L, %L)', 'sales', day, day,
    '{"employee":"not-a-uuid"}'), 'ASH:invalid');
  -- Nobody writes notifications directly.
  perform pg_temp.expect_error(format(
    'insert into public.notifications (recipient_id, kind, link, record_type, record_id) values (%L, %L, %L, %L, %L)',
    cashier, 'low_stock', '/workspace', 'x', 'y'), 'permission denied for table notifications');
end;
$$;

rollback;
select 'phase_8_reports_notifications passed' as result;
