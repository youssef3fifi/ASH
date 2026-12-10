-- Phase 7 acceptance checks. Run against the isolated development project
-- after the Phase 2 to 7 migrations. Every fixture is rolled back.
begin;

insert into auth.users (id, email)
select 'e7000000-0000-4000-8000-000000000001', 'admin@phase7-test.invalid'
where not exists (select from public.employees where role = 'admin');
update auth.users set raw_app_meta_data =
  '{"ash_employee":{"display_name":"Test administrator","role":"admin"}}'
where id = 'e7000000-0000-4000-8000-000000000001';
set constraints auth.ash_provision_employee immediate;
select set_config('ash_test.admin_id', (select id::text from public.employees where role = 'admin'), true);
insert into auth.users (id, email, raw_app_meta_data) values
  ('e7000000-0000-4000-8000-000000000002', 'cashier@phase7-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Phase7 cashier',
      'role', 'cashier', 'actor_id', current_setting('ash_test.admin_id')))),
  ('e7000000-0000-4000-8000-000000000003', 'tech1@phase7-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Phase7 tech one',
      'role', 'technician', 'actor_id', current_setting('ash_test.admin_id')))),
  ('e7000000-0000-4000-8000-000000000004', 'tech2@phase7-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Phase7 tech two',
      'role', 'technician', 'actor_id', current_setting('ash_test.admin_id'))));

create temporary table phase7 (name text primary key, id uuid, amount numeric) on commit drop;
grant all on phase7 to authenticated;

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
  $$ select pg_temp.as_employee('e7000000-0000-4000-8000-000000000002'); $$;
create function pg_temp.tech1() returns void language sql as
  $$ select pg_temp.as_employee('e7000000-0000-4000-8000-000000000003'); $$;
create function pg_temp.tech2() returns void language sql as
  $$ select pg_temp.as_employee('e7000000-0000-4000-8000-000000000004'); $$;
create function pg_temp.admin() returns void language sql as
  $$ select pg_temp.as_employee(current_setting('ash_test.admin_id')); $$;
create function pg_temp.id_of(target text) returns uuid language sql as
  $$ select id from phase7 where name = target $$;
create function pg_temp.remember(target text, value uuid) returns void language sql as
  $$ insert into phase7 (name, id) values (target, value) $$;
-- Owner reads, not through the employee's access.
create function pg_temp.available(target uuid) returns numeric language sql security definer as
  $$ select coalesce(sum(quantity_available), 0) from public.stock_lots where product_id = target $$;
create function pg_temp.damaged(target uuid) returns numeric language sql security definer as
  $$ select coalesce(sum(quantity_damaged), 0) from public.stock_lots where product_id = target $$;
create function pg_temp.account(target text) returns numeric language sql security definer as
  $$ select coalesce(sum(amount), 0) from public.fund_movements where account = target $$;
create function pg_temp.all_funds() returns numeric language sql security definer as
  $$ select coalesce(sum(amount), 0) from public.fund_movements $$;
create function pg_temp.custody(target uuid) returns numeric language sql security definer as
  $$ select coalesce(sum(amount), 0) from public.fund_movements where account = 'custody' and custodian_id = target $$;
-- Recognized sales revenue: final invoices less returns and warranty refunds.
create function pg_temp.sales_revenue() returns numeric language sql security definer as $$
  select coalesce((select sum(total) from public.sales_invoices where status = 'final'), 0)
    - coalesce((select sum(refund_amount) from public.sales_returns), 0)
    - coalesce((select sum(refund_amount) from public.warranty_replacements), 0)
    + coalesce((select sum(total) from public.repair_invoices), 0) $$;
create function pg_temp.earnings(source uuid) returns table (rows bigint, total numeric)
language sql security definer as
  $$ select count(*), coalesce(sum(amount), 0) from public.commission_earnings where source_id = source $$;
create function pg_temp.backdate(target uuid, days integer) returns void language sql security definer as
  $$ update public.sales_invoices set created_at = created_at - make_interval(days => days) where id = target $$;
create function pg_temp.invoice_count() returns bigint language sql security definer as
  $$ select count(*) from public.sales_invoices $$;

set local role authenticated;

-- Fixtures: items with and without warranty, commission plans, a customer
-- and an open cashier shift.
select pg_temp.admin();
do $$
declare
  piece smallint := (select id from public.units where code = 'piece');
  retail smallint := (select id from public.price_lists where code = 'retail');
begin
  perform pg_temp.remember('widget', public.save_product(jsonb_build_object('name', 'Phase7 widget',
    'base_unit_id', piece, 'warranty_days', 30, 'prices', jsonb_build_object(retail::text, 100))));
  perform pg_temp.remember('radio', public.save_product(jsonb_build_object('name', 'Phase7 radio',
    'base_unit_id', piece, 'warranty_days', 30, 'prices', jsonb_build_object(retail::text, 300))));
  perform pg_temp.remember('plain', public.save_product(jsonb_build_object('name', 'Phase7 plain',
    'base_unit_id', piece, 'prices', jsonb_build_object(retail::text, 50))));
  perform public.record_opening_stock(pg_temp.id_of('widget'), piece, 10, 40, null, null, gen_random_uuid());
  perform public.record_opening_stock(pg_temp.id_of('radio'), piece, 1, 200, null, null, gen_random_uuid());
  perform public.record_opening_stock(pg_temp.id_of('plain'), piece, 10, 20, null, null, gen_random_uuid());
  insert into phase7 (name, amount) values ('retail', retail);
  perform public.save_maintenance_settings(50, 150);
  perform public.save_compensation_plan('e7000000-0000-4000-8000-000000000002',
    jsonb_build_object('pay_type', 'salary_commission', 'commission_percent', 2, 'salary', 5000));
  perform public.save_compensation_plan('e7000000-0000-4000-8000-000000000003',
    jsonb_build_object('pay_type', 'commission', 'commission_percent', 10));
  perform public.save_compensation_plan('e7000000-0000-4000-8000-000000000004',
    jsonb_build_object('pay_type', 'commission', 'commission_percent', 20));
  perform pg_temp.expect_error(format('select public.save_compensation_plan(%L, %L)',
    'e7000000-0000-4000-8000-000000000004', jsonb_build_object('pay_type', 'commission', 'commission_percent', 120)),
    'ASH:invalid_percent');

  perform pg_temp.cashier();
  perform pg_temp.remember('customer', public.save_customer(jsonb_build_object('name', 'Phase7 Customer',
    'phone', '01000007001')));
  perform public.open_shift(greatest(pg_temp.account('cash'), 0), gen_random_uuid());
end;
$$;

-- Custody: a technician holding 800 hands over 500 (declared 600). The drawer
-- rises by 500, custody falls to 300, and total funds and revenue are unchanged.
do $$
declare
  job uuid;
  handover uuid;
  key uuid := gen_random_uuid();
  tech uuid := 'e7000000-0000-4000-8000-000000000003';
  drawer numeric;
  funds numeric;
  revenue numeric;
begin
  perform pg_temp.cashier();
  job := public.create_repair_job(jsonb_build_object('kind', 'workshop', 'customer_id', pg_temp.id_of('customer'),
    'device_type', 'Heater', 'problem', 'No heat', 'technician_id', tech), gen_random_uuid());
  perform pg_temp.tech1();
  perform public.record_repair_deposit(job, jsonb_build_object('method', 'cash', 'amount', '800'), gen_random_uuid());
  if pg_temp.custody(tech) <> 800 then raise exception 'Setup: custody is not 800'; end if;

  perform pg_temp.expect_error('select public.start_custody_handover(900, null, gen_random_uuid())',
    'ASH:exceeds_custody');
  handover := public.start_custody_handover(600, 'Cash from the heater job', gen_random_uuid());
  perform pg_temp.expect_error('select public.start_custody_handover(100, null, gen_random_uuid())',
    'ASH:handover_pending');
  perform pg_temp.expect_error(format('select public.confirm_custody_handover(%L, 500, null, gen_random_uuid())',
    handover), 'ASH:forbidden');

  perform pg_temp.cashier();
  perform pg_temp.expect_error('select public.start_custody_handover(100, null, gen_random_uuid())', 'ASH:forbidden');
  perform pg_temp.expect_error(format('select public.confirm_custody_handover(%L, 700, null, gen_random_uuid())',
    handover), 'ASH:exceeds_declared');
  drawer := pg_temp.account('cash');
  funds := pg_temp.all_funds();
  revenue := pg_temp.sales_revenue();
  perform public.confirm_custody_handover(handover, 500, 'Short by 100', key);
  -- The same confirmation again (retry) and a second confirmation move nothing.
  perform public.confirm_custody_handover(handover, 500, 'Short by 100', key);
  perform pg_temp.expect_error(format('select public.confirm_custody_handover(%L, 500, null, gen_random_uuid())',
    handover), 'ASH:handover_closed');
  if pg_temp.account('cash') - drawer <> 500 then raise exception 'Drawer did not rise by 500'; end if;
  if pg_temp.custody(tech) <> 300 then raise exception 'Custody is %, expected 300', pg_temp.custody(tech); end if;
  if pg_temp.all_funds() <> funds then raise exception 'A handover changed total funds'; end if;
  if pg_temp.sales_revenue() <> revenue then raise exception 'A handover changed revenue'; end if;

  perform pg_temp.tech1();
  perform pg_temp.expect_error('select public.start_custody_handover(400, null, gen_random_uuid())',
    'ASH:exceeds_custody');
  handover := public.start_custody_handover(300, null, gen_random_uuid());
  perform public.cancel_custody_handover(handover, 'Will bring it tomorrow');
  if pg_temp.custody(tech) <> 300 then raise exception 'Cancelling a handover moved money'; end if;
end;
$$;

-- Expenses and owner money. The cashier records an expense but sees no
-- compensation or commission data.
do $$
declare
  drawer numeric;
  bank numeric := pg_temp.account('bank_transfer');
  expense uuid;
begin
  perform pg_temp.tech1();
  perform pg_temp.expect_error(format('select public.record_expense(%L, gen_random_uuid())',
    jsonb_build_object('amount', '10', 'description', 'Tea')), 'ASH:forbidden');
  perform pg_temp.cashier();
  drawer := pg_temp.account('cash');
  expense := public.record_expense(jsonb_build_object('amount', '50', 'description', 'Shop cleaning',
    'method', 'cash'), gen_random_uuid());
  if pg_temp.account('cash') - drawer <> -50 then raise exception 'A drawer expense did not leave the drawer'; end if;
  if not exists (select from public.expenses where id = expense) then raise exception 'The cashier cannot see their expense'; end if;
  perform pg_temp.expect_error(format('select public.record_expense(%L, gen_random_uuid())',
    jsonb_build_object('amount', '10', 'description', 'Tea', 'expense_date', '2999-01-01')), 'ASH:future_date');
  if exists (select from public.compensation_plans) or exists (select from public.commission_earnings) then
    raise exception 'The cashier can read compensation data';
  end if;
  perform pg_temp.expect_error('select * from public.commission_summary()', 'ASH:forbidden');
  perform pg_temp.expect_error(format('select public.record_owner_transaction(%L, gen_random_uuid())',
    jsonb_build_object('kind', 'deposit', 'amount', '100')), 'ASH:forbidden');

  perform pg_temp.admin();
  drawer := pg_temp.account('cash');
  perform public.record_owner_transaction(jsonb_build_object('kind', 'deposit', 'amount', '1000',
    'method', 'bank_transfer', 'note', 'Capital'), gen_random_uuid());
  perform public.record_owner_transaction(jsonb_build_object('kind', 'withdrawal', 'amount', '200',
    'method', 'cash'), gen_random_uuid());
  if pg_temp.account('bank_transfer') - bank <> 1000 or pg_temp.account('cash') - drawer <> -200 then
    raise exception 'Owner money did not post to the right accounts';
  end if;
end;
$$;

-- Sales, partial returns, refunds and the cashier's commission.
do $$
declare
  retail numeric := (select amount from phase7 where name = 'retail');
  widget uuid := pg_temp.id_of('widget');
  cart jsonb;
  key uuid := gen_random_uuid();
  invoice uuid;
  line bigint;
  drawer numeric;
  instapay numeric;
  revenue numeric;
  first_return uuid;
  second_return uuid;
begin
  perform pg_temp.cashier();
  cart := jsonb_build_object('price_list_id', retail, 'discount', '50',
    'lines', jsonb_build_array(jsonb_build_object('product_id', widget, 'quantity', 5)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '450')));
  invoice := public.checkout_sale(cart, key);
  if public.checkout_sale(cart, key) <> invoice then raise exception 'A retried sale made another invoice'; end if;
  if (select total from pg_temp.earnings(invoice)) <> 9 or (select rows from pg_temp.earnings(invoice)) <> 1 then
    raise exception 'Cashier commission should be one row of 9.00: %', to_jsonb(pg_temp.earnings(invoice));
  end if;
  line := (select id from public.sales_invoice_lines where invoice_id = invoice);
  perform pg_temp.remember('sale', invoice);

  -- Return 2 of 5 in good condition: back on the shelf, 2/5 of 450 refunded in cash.
  drawer := pg_temp.account('cash');
  revenue := pg_temp.sales_revenue();
  first_return := public.create_sales_return(invoice, jsonb_build_object('lines', jsonb_build_array(
    jsonb_build_object('line_id', line, 'quantity', 2, 'condition', 'good'))), gen_random_uuid());
  if (select refund_amount from public.sales_returns where id = first_return) <> 180 then
    raise exception 'Refund is not the discounted line price';
  end if;
  if pg_temp.account('cash') - drawer <> -180 or revenue - pg_temp.sales_revenue() <> 180 then
    raise exception 'The refund did not reduce the drawer and revenue by 180';
  end if;
  if pg_temp.available(widget) <> 7 then raise exception 'Good returned units are not available again'; end if;

  -- 4 more would exceed what is left.
  perform pg_temp.expect_error(format('select public.create_sales_return(%L, %L, gen_random_uuid())', invoice,
    jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('line_id', line, 'quantity', 4)))),
    'ASH:return_exceeds_sold');

  -- The last 3 come back damaged and are refunded by InstaPay.
  drawer := pg_temp.account('cash');
  instapay := pg_temp.account('instapay');
  second_return := public.create_sales_return(invoice, jsonb_build_object('refund_method', 'instapay',
    'lines', jsonb_build_array(jsonb_build_object('line_id', line, 'quantity', 3, 'condition', 'damaged'))),
    gen_random_uuid());
  if (select refund_amount from public.sales_returns where id = second_return) <> 270
      or not (select method_differs from public.sales_returns where id = second_return) then
    raise exception 'The last units should refund the rest (270) by another method';
  end if;
  if pg_temp.account('cash') <> drawer or pg_temp.account('instapay') - instapay <> -270 then
    raise exception 'An InstaPay refund of a cash sale touched the drawer';
  end if;
  if pg_temp.available(widget) <> 7 or pg_temp.damaged(widget) <> 3 then
    raise exception 'Damaged returns went to available stock';
  end if;
  -- Damaged stock is never sold.
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, gen_random_uuid())',
    jsonb_build_object('price_list_id', retail, 'lines', jsonb_build_array(jsonb_build_object('product_id', widget,
      'quantity', 8)), 'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '800')))),
    'ASH:insufficient_stock');
  -- A returned invoice cannot be edited or cancelled; the commission stays.
  perform pg_temp.expect_error(format('select public.cancel_sale(%L, %L, gen_random_uuid())', invoice, 'x'),
    'ASH:invoice_has_returns');
  if (select total from pg_temp.earnings(invoice)) <> 9 then raise exception 'A return changed the commission'; end if;
end;
$$;

-- The 14-day window: the cashier cannot return an older invoice; the
-- administrator can. A cancelled invoice keeps its earned commission.
do $$
declare
  retail numeric := (select amount from phase7 where name = 'retail');
  invoice uuid;
  cancelled uuid;
  line bigint;
  returned uuid;
begin
  perform pg_temp.cashier();
  invoice := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('plain'), 'quantity', 2)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '100'))), gen_random_uuid());
  line := (select id from public.sales_invoice_lines where invoice_id = invoice);
  perform pg_temp.backdate(invoice, 15);
  perform pg_temp.expect_error(format('select public.create_sales_return(%L, %L, gen_random_uuid())', invoice,
    jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('line_id', line, 'quantity', 1)))),
    'ASH:return_window_closed');
  perform pg_temp.admin();
  returned := public.create_sales_return(invoice, jsonb_build_object('lines', jsonb_build_array(
    jsonb_build_object('line_id', line, 'quantity', 1))), gen_random_uuid());
  if not (select late from public.sales_returns where id = returned) then raise exception 'Late return not marked'; end if;

  perform pg_temp.cashier();
  cancelled := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('plain'), 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '50'))), gen_random_uuid());
  perform public.cancel_sale(cancelled, 'Customer changed mind', gen_random_uuid());
  if (select total from pg_temp.earnings(cancelled)) <> 1 then
    raise exception 'Cancelling the invoice reversed the earned commission';
  end if;
end;
$$;

-- Warranty: a swap inside the warranty is not a sale; outside it is refused;
-- with no stock the value is refunded; an item without warranty is refused.
do $$
declare
  retail numeric := (select amount from phase7 where name = 'retail');
  widget uuid := pg_temp.id_of('widget');
  invoice uuid;
  old_invoice uuid;
  radio_invoice uuid;
  plain_invoice uuid;
  claim uuid;
  invoices bigint;
  drawer numeric;
  revenue numeric;
begin
  perform pg_temp.cashier();
  invoice := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', widget, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '100'))), gen_random_uuid());
  old_invoice := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', widget, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '100'))), gen_random_uuid());
  radio_invoice := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('radio'), 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '300'))), gen_random_uuid());
  plain_invoice := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('plain'), 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '50'))), gen_random_uuid());
  perform pg_temp.backdate(old_invoice, 31);

  invoices := pg_temp.invoice_count();
  drawer := pg_temp.account('cash');
  revenue := pg_temp.sales_revenue();
  perform pg_temp.expect_error(format('select public.claim_warranty(%L, %L, gen_random_uuid())', invoice,
    jsonb_build_object('line_id', (select id from public.sales_invoice_lines where invoice_id = invoice),
      'quantity', 1)), 'ASH:fault_required');
  claim := public.claim_warranty(invoice, jsonb_build_object('line_id',
    (select id from public.sales_invoice_lines where invoice_id = invoice), 'quantity', 1, 'fault', 'Does not start'),
    gen_random_uuid());
  if (select outcome from public.warranty_replacements where id = claim) <> 'replaced' then
    raise exception 'A unit in stock was not swapped';
  end if;
  if pg_temp.invoice_count() <> invoices or pg_temp.account('cash') <> drawer or pg_temp.sales_revenue() <> revenue then
    raise exception 'A warranty swap was recorded as a sale or moved money';
  end if;
  if pg_temp.damaged(widget) <> 4 then raise exception 'The faulty unit did not go to damaged stock'; end if;

  perform pg_temp.expect_error(format('select public.claim_warranty(%L, %L, gen_random_uuid())', old_invoice,
    jsonb_build_object('line_id', (select id from public.sales_invoice_lines where invoice_id = old_invoice),
      'quantity', 1, 'fault', 'Broken')), 'ASH:warranty_expired');
  perform pg_temp.expect_error(format('select public.claim_warranty(%L, %L, gen_random_uuid())', plain_invoice,
    jsonb_build_object('line_id', (select id from public.sales_invoice_lines where invoice_id = plain_invoice),
      'quantity', 1, 'fault', 'Broken')), 'ASH:no_warranty');

  -- The only radio was sold: no stock, so its value is refunded.
  claim := public.claim_warranty(radio_invoice, jsonb_build_object('line_id',
    (select id from public.sales_invoice_lines where invoice_id = radio_invoice), 'quantity', 1, 'fault', 'No sound'),
    gen_random_uuid());
  if (select outcome from public.warranty_replacements where id = claim) <> 'refunded'
      or (select refund_amount from public.warranty_replacements where id = claim) <> 300
      or drawer - pg_temp.account('cash') <> 300 then
    raise exception 'Without stock the radio should be refunded 300 from the drawer';
  end if;
  if pg_temp.available(pg_temp.id_of('radio')) <> 0 or pg_temp.damaged(pg_temp.id_of('radio')) <> 1 then
    raise exception 'The faulty radio was not kept as damaged stock';
  end if;
end;
$$;

-- Repair commission: a 70/30 split earns two rows once the invoice is fully
-- paid, and only once. The repair warranty is printed from the job.
do $$
declare
  job uuid;
  solo uuid;
  invoice uuid;
  solo_invoice uuid;
  tech1 uuid := 'e7000000-0000-4000-8000-000000000003';
  tech2 uuid := 'e7000000-0000-4000-8000-000000000004';
begin
  perform pg_temp.admin();
  perform public.save_repair_warranty_default(90);
  perform pg_temp.cashier();
  job := public.create_repair_job(jsonb_build_object('kind', 'workshop', 'customer_id', pg_temp.id_of('customer'),
    'device_type', 'Fridge', 'problem', 'Noise', 'technician_id', tech1), gen_random_uuid());
  perform public.set_repair_warranty(job, 30);
  perform pg_temp.tech1();
  perform public.set_repair_status(job, 'under_repair', null, gen_random_uuid());
  perform public.save_repair_price(job, jsonb_build_object('labor_charge', '400', 'inspection_charge', '50'),
    gen_random_uuid());
  perform public.set_repair_status(job, 'repaired', null, gen_random_uuid());
  perform pg_temp.expect_error(format('select public.set_commission_split(%L, %L)', job,
    jsonb_build_array(jsonb_build_object('technician_id', tech1, 'percent', 70))), 'ASH:forbidden');
  perform pg_temp.admin();
  perform pg_temp.expect_error(format('select public.set_commission_split(%L, %L)', job,
    jsonb_build_array(jsonb_build_object('technician_id', tech1, 'percent', 70),
      jsonb_build_object('technician_id', tech2, 'percent', 20))), 'ASH:invalid_split');
  perform public.set_commission_split(job, jsonb_build_array(jsonb_build_object('technician_id', tech1, 'percent', 70),
    jsonb_build_object('technician_id', tech2, 'percent', 30)));

  perform pg_temp.cashier();
  invoice := public.finalize_repair_invoice(job, jsonb_build_object('payments',
    jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '100'))), gen_random_uuid());
  if (select warranty_days from public.repair_invoices where id = invoice) <> 30 then
    raise exception 'The job warranty was not printed on the invoice';
  end if;
  if (select rows from pg_temp.earnings(invoice)) <> 0 then raise exception 'Commission earned before full payment'; end if;
  perform public.collect_repair_debt(invoice, jsonb_build_object('method', 'instapay', 'amount', '350'),
    gen_random_uuid());
  -- 450 x 70% x 10% = 31.50 and 450 x 30% x 20% = 27.00.
  if (select rows from pg_temp.earnings(invoice)) <> 2 or (select total from pg_temp.earnings(invoice)) <> 58.50 then
    raise exception 'The split earned %', to_jsonb(pg_temp.earnings(invoice));
  end if;
  perform pg_temp.expect_error(format('select public.collect_repair_debt(%L, %L, gen_random_uuid())', invoice,
    jsonb_build_object('method', 'cash', 'amount', '1')), 'ASH:overpaid');
  if (select rows from pg_temp.earnings(invoice)) <> 2 then raise exception 'Commission earned twice'; end if;

  -- No split: the main technician earns all, on labor after its discount
  -- share, parts excluded. Paid in full at billing.
  solo := public.create_repair_job(jsonb_build_object('kind', 'workshop', 'customer_id', pg_temp.id_of('customer'),
    'device_type', 'Oven', 'problem', 'Cold', 'technician_id', tech2), gen_random_uuid());
  perform pg_temp.tech2();
  perform public.set_repair_status(solo, 'under_repair', null, gen_random_uuid());
  perform public.save_repair_price(solo, jsonb_build_object('labor_charge', '200', 'inspection_charge', '0'),
    gen_random_uuid());
  perform public.set_repair_status(solo, 'repaired', null, gen_random_uuid());
  perform pg_temp.cashier();
  solo_invoice := public.finalize_repair_invoice(solo, jsonb_build_object('discount', '20', 'payments',
    jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '180'))), gen_random_uuid());
  if (select warranty_days from public.repair_invoices where id = solo_invoice) <> 90 then
    raise exception 'The default repair warranty was not printed';
  end if;
  -- (200 - 20) x 20% = 36.00 for tech2 only.
  perform pg_temp.admin();
  if (select count(*) from public.commission_earnings where source_id = solo_invoice and employee_id = tech2) <> 1
      or (select total from pg_temp.earnings(solo_invoice)) <> 36 then
    raise exception 'Main technician commission is wrong: %', to_jsonb(pg_temp.earnings(solo_invoice));
  end if;
  perform pg_temp.remember('repair_invoice', invoice);
end;
$$;

-- Commission payments never exceed what is owed.
do $$
declare
  tech1 uuid := 'e7000000-0000-4000-8000-000000000003';
  drawer numeric;
begin
  perform pg_temp.cashier();
  perform pg_temp.expect_error(format('select public.pay_commission(%L, %L, gen_random_uuid())', tech1,
    jsonb_build_object('amount', '10')), 'ASH:forbidden');
  perform pg_temp.admin();
  if (select owed from public.commission_summary() where employee_id = tech1) <> 31.50 then
    raise exception 'tech1 should be owed 31.50';
  end if;
  perform pg_temp.expect_error(format('select public.pay_commission(%L, %L, gen_random_uuid())', tech1,
    jsonb_build_object('amount', '40', 'method', 'cash')), 'ASH:exceeds_owed');
  drawer := pg_temp.account('cash');
  perform public.pay_commission(tech1, jsonb_build_object('amount', '31.50', 'method', 'cash'), gen_random_uuid());
  if drawer - pg_temp.account('cash') <> 31.50 then raise exception 'Commission payment did not leave the drawer'; end if;
  perform pg_temp.expect_error(format('select public.pay_commission(%L, %L, gen_random_uuid())', tech1,
    jsonb_build_object('amount', '0.01', 'method', 'cash')), 'ASH:exceeds_owed');
end;
$$;

reset role;

-- Ledger checks: lots match movements in both buckets; every refund,
-- expense, owner entry, commission payment and handover matches its fund
-- movements; returned units never exceed what was sold.
do $$
begin
  if exists (
    select from public.stock_lots as lot
    left join lateral (
      select coalesce(sum(quantity) filter (where bucket = 'available'), 0) as available,
        coalesce(sum(quantity) filter (where bucket = 'damaged'), 0) as damaged
      from public.inventory_movements where lot_id = lot.id
    ) as ledger on true
    where ledger.available <> lot.quantity_available or ledger.damaged <> lot.quantity_damaged
  ) then raise exception 'Lot balances do not match the movement ledger';
  end if;
  if (select coalesce(sum(amount), 0) from public.fund_movements where kind = 'sale_refund')
      <> -(select coalesce(sum(refund_amount), 0) from public.sales_returns) then
    raise exception 'Return refunds do not reconcile';
  end if;
  if exists (select from public.sales_returns as entry where entry.refund_amount <>
      (select coalesce(sum(refund_amount), 0) from public.sales_return_lines where return_id = entry.id)) then
    raise exception 'Return lines do not add up';
  end if;
  if (select coalesce(sum(amount), 0) from public.fund_movements where kind = 'warranty_refund')
      <> -(select coalesce(sum(refund_amount), 0) from public.warranty_replacements) then
    raise exception 'Warranty refunds do not reconcile';
  end if;
  if (select coalesce(sum(amount), 0) from public.fund_movements where kind = 'expense')
      <> -(select coalesce(sum(amount), 0) from public.expenses) then
    raise exception 'Expenses do not reconcile';
  end if;
  if (select coalesce(sum(amount), 0) from public.fund_movements where kind = 'commission_payment')
      <> -(select coalesce(sum(amount), 0) from public.commission_payments) then
    raise exception 'Commission payments do not reconcile';
  end if;
  if (select coalesce(sum(amount), 0) from public.fund_movements where kind = 'owner_withdrawal')
      <> -(select coalesce(sum(amount), 0) from public.owner_transactions where kind = 'withdrawal') then
    raise exception 'Owner withdrawals do not reconcile';
  end if;
  if (select coalesce(sum(amount), 0) from public.fund_movements where kind = 'custody_handover') <> 0
      or (select coalesce(sum(amount), 0) from public.fund_movements where kind = 'custody_handover' and account = 'cash')
        <> (select coalesce(sum(amount_received), 0) from public.custody_handovers where status = 'confirmed') then
    raise exception 'Custody handovers do not reconcile';
  end if;
  if exists (select from public.sales_invoice_lines as line
      where (select coalesce(sum(quantity), 0) from public.sales_return_lines where invoice_line_id = line.id)
        + (select coalesce(sum(quantity), 0) from public.warranty_replacements
            where invoice_line_id = line.id and outcome = 'refunded') > line.quantity) then
    raise exception 'A line returned more than it sold';
  end if;
  if exists (select from public.commission_payments as payment group by payment.employee_id
      having sum(payment.amount) > (select coalesce(sum(amount), 0) from public.commission_earnings
        where employee_id = payment.employee_id)) then
    raise exception 'Commission paid above earnings';
  end if;
end;
$$;

rollback;
select 'phase_7_returns_custody_commissions passed' as result;
