-- Phase 5 acceptance checks. Run against the isolated development project
-- after the Phase 2 to 5 migrations. Every fixture is rolled back.
begin;

insert into auth.users (id, email)
select 'e0000000-0000-4000-8000-000000000001', 'admin@phase5-test.invalid'
where not exists (select from public.employees where role = 'admin');
update auth.users set raw_app_meta_data =
  '{"ash_employee":{"display_name":"Test administrator","role":"admin"}}'
where id = 'e0000000-0000-4000-8000-000000000001';
set constraints auth.ash_provision_employee immediate;
select set_config('ash_test.admin_id', (select id::text from public.employees where role = 'admin'), true);
insert into auth.users (id, email, raw_app_meta_data) values
  ('e0000000-0000-4000-8000-000000000002', 'cashier1@phase5-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Cashier one',
      'role', 'cashier', 'actor_id', current_setting('ash_test.admin_id')))),
  ('e0000000-0000-4000-8000-000000000003', 'cashier2@phase5-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Cashier two',
      'role', 'cashier', 'actor_id', current_setting('ash_test.admin_id'))));

create temporary table phase5 (name text primary key, id uuid, amount numeric) on commit drop;
grant all on phase5 to authenticated;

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
create function pg_temp.cashier1() returns void language sql as
  $$ select pg_temp.as_employee('e0000000-0000-4000-8000-000000000002'); $$;
create function pg_temp.cashier2() returns void language sql as
  $$ select pg_temp.as_employee('e0000000-0000-4000-8000-000000000003'); $$;
create function pg_temp.admin() returns void language sql as
  $$ select pg_temp.as_employee(current_setting('ash_test.admin_id')); $$;
create function pg_temp.id_of(target text) returns uuid language sql as
  $$ select id from phase5 where name = target $$;
create function pg_temp.available(target uuid) returns numeric language sql security definer as
  $$ select coalesce(sum(quantity_available), 0) from public.stock_lots where product_id = target $$;
-- Balances are read as the database owner, not through the cashier's access.
create function pg_temp.account(target text) returns numeric language sql security definer as
  $$ select coalesce(sum(amount), 0) from public.fund_movements where account = target $$;

create function pg_temp.opening_difference(target uuid) returns numeric language sql security definer as
  $$ select difference from public.cash_discrepancies where shift_id = target and stage = 'opening' $$;

set local role authenticated;

-- Fixtures: items with retail prices and minimums, and opening stock.
select pg_temp.admin();
do $$
declare
  piece smallint := (select id from public.units where code = 'piece');
  meter smallint := (select id from public.units where code = 'meter');
  roll smallint := (select id from public.units where code = 'roll');
  retail smallint := (select id from public.price_lists where code = 'retail');
  technician smallint := (select id from public.price_lists where code = 'technician');
begin
  insert into phase5 (name, id) values
    ('fan', public.save_product(jsonb_build_object('name', 'Phase5 fan', 'base_unit_id', piece, 'min_price', 80,
      'prices', jsonb_build_object(retail::text, 100, technician::text, 90)))),
    ('last', public.save_product(jsonb_build_object('name', 'Phase5 last unit', 'base_unit_id', piece,
      'prices', jsonb_build_object(retail::text, 30)))),
    ('cable', public.save_product(jsonb_build_object('name', 'Phase5 cable', 'base_unit_id', meter, 'min_price', 4,
      'units', jsonb_build_array(jsonb_build_object('unit_id', roll, 'factor', 100)),
      'prices', jsonb_build_object(retail::text, 5))));
  perform public.record_opening_stock(pg_temp.id_of('fan'), piece, 10, 50, null, null, gen_random_uuid());
  perform public.record_opening_stock(pg_temp.id_of('last'), piece, 1, 20, null, null, gen_random_uuid());
  perform public.record_opening_stock(pg_temp.id_of('cable'), meter, 300, 2, null, null, gen_random_uuid());
  perform public.set_price_approval_code('4821');
  insert into phase5 (name, amount) values ('retail', retail), ('technician', technician);
  -- The administrator does not sell by default.
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, gen_random_uuid())',
    jsonb_build_object('price_list_id', retail, 'lines', '[]'::jsonb)), 'ASH:forbidden');
  perform pg_temp.expect_error($s$select public.open_shift(0, gen_random_uuid())$s$, 'ASH:forbidden');
end;
$$;

-- A sale needs an open shift. Two shifts on the shared drawer add no funds.
do $$
declare
  drawer numeric := pg_temp.account('cash');
  first_shift uuid;
  retry uuid;
  key uuid := gen_random_uuid();
begin
  perform pg_temp.cashier1();
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, gen_random_uuid())',
    jsonb_build_object('price_list_id', (select amount from phase5 where name = 'retail'),
      'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('fan'), 'quantity', 1)))),
    'ASH:no_open_shift');
  first_shift := public.open_shift(greatest(drawer, 0) + 500, key);
  retry := public.open_shift(greatest(drawer, 0) + 500, key);
  if retry <> first_shift then raise exception 'Repeated shift opening created another shift'; end if;
  perform pg_temp.expect_error('select public.open_shift(0, gen_random_uuid())', 'ASH:shift_already_open');
  perform pg_temp.cashier2();
  perform public.open_shift(greatest(drawer, 0), gen_random_uuid());
  if pg_temp.account('cash') <> drawer then raise exception 'Opening shifts changed company funds'; end if;
  -- The difference counted over the drawer waits for review; nothing is posted.
  insert into phase5 (name, amount) values ('difference', greatest(drawer, 0) + 500 - drawer);
  if pg_temp.opening_difference(first_shift) is distinct from greatest(drawer, 0) + 500 - drawer then
    raise exception 'Opening difference was not recorded for review';
  end if;
  insert into phase5 (name, id) values ('shift1', first_shift);
end;
$$;

-- Split tender with cash change, invoice discount, FIFO cost, idempotent retry.
do $$
declare
  retail numeric := (select amount from phase5 where name = 'retail');
  cart jsonb;
  key uuid := gen_random_uuid();
  invoice uuid;
  again uuid;
  cash_before numeric := pg_temp.account('cash');
  bank_before numeric := pg_temp.account('bank_transfer');
  saved public.sales_invoices;
  next_number bigint;
begin
  perform pg_temp.cashier1();
  cart := jsonb_build_object('price_list_id', retail, 'discount', '10',
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('fan'), 'quantity', 2),
      jsonb_build_object('kind', 'service', 'description', 'Installation', 'quantity', 1, 'unit_price', '40')),
    'payments', jsonb_build_array(jsonb_build_object('method', 'card', 'amount', '50'),
      jsonb_build_object('method', 'cash', 'amount', '250')));
  invoice := public.checkout_sale(cart, key);
  again := public.checkout_sale(cart, key);
  if again <> invoice then raise exception 'Retry returned a different invoice'; end if;
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, %L)',
    cart || jsonb_build_object('discount', '0'), key), 'ASH:idempotency_mismatch');
  select * into saved from public.sales_invoices where id = invoice;
  -- 2 x 100 + 40 = 240, less 10 = 230; card 50, cash 250 hands back 70.
  if saved.total <> 230 or saved.change_due <> 70 or saved.cash_tendered <> 250 then
    raise exception 'Totals or change are wrong: %', to_jsonb(saved);
  end if;
  if pg_temp.account('cash') - cash_before <> 180 or pg_temp.account('bank_transfer') - bank_before <> 50 then
    raise exception 'Payments did not reach the drawer and the bank';
  end if;
  if pg_temp.available(pg_temp.id_of('fan')) <> 8 then raise exception 'Stock did not leave once'; end if;
  if (select count(*) from public.sales_invoices where operation_id = saved.operation_id) <> 1 then
    raise exception 'Duplicate invoice';
  end if;
  -- Numbers are company-wide and gapless.
  perform pg_temp.cashier2();
  again := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('cable'), 'quantity', 1,
      'unit_id', (select id from public.units where code = 'roll'))),
    'payments', jsonb_build_array(jsonb_build_object('method', 'instapay', 'amount', '500'))), gen_random_uuid());
  select number into next_number from public.sales_invoices where id = again;
  if next_number <> saved.number + 1 then raise exception 'Invoice numbers are not sequential'; end if;
  -- Cashier two cannot see cashier one's invoice.
  if exists (select from public.sales_invoices where id = invoice) then
    raise exception 'A cashier can read another cashier''s invoice';
  end if;
  perform pg_temp.expect_error(format('select public.cancel_sale(%L, %L, gen_random_uuid())', invoice, 'test'),
    'ASH:forbidden');
  insert into phase5 (name, id) values ('split', invoice), ('cable_sale', again);
end;
$$;

-- Payment rules: the whole amount, no card overpayment.
do $$
declare
  cart jsonb := jsonb_build_object('price_list_id', (select amount from phase5 where name = 'retail'),
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('fan'), 'quantity', 1)));
begin
  perform pg_temp.cashier1();
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, gen_random_uuid())',
    cart || jsonb_build_object('payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '60')))),
    'ASH:not_fully_paid');
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, gen_random_uuid())',
    cart || jsonb_build_object('payments', jsonb_build_array(jsonb_build_object('method', 'card', 'amount', '150')))),
    'ASH:overpaid');
  if pg_temp.available(pg_temp.id_of('fan')) <> 8 then raise exception 'A refused sale moved stock'; end if;
end;
$$;

-- Below the minimum: refused, then allowed with the administrator's code, and
-- for a cashier granted the permission. Each exception is recorded.
do $$
declare
  retail numeric := (select amount from phase5 where name = 'retail');
  cart jsonb := jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('fan'), 'quantity', 1,
      'unit_price', '70')),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '70')));
  granted uuid;
  invoice uuid;
  exception_row public.sales_price_exceptions;
begin
  perform pg_temp.cashier1();
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, gen_random_uuid())', cart),
    'ASH:below_minimum');
  -- An invoice discount that pushes a line under its minimum is refused too.
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, gen_random_uuid())',
    jsonb_build_object('price_list_id', retail, 'discount', '25',
      'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('fan'), 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '75')))), 'ASH:below_minimum');
  if public.request_price_approval('1111') is not null then raise exception 'A wrong code was accepted'; end if;
  granted := public.request_price_approval('4821');
  if granted is null then raise exception 'The administrator code was refused'; end if;
  invoice := public.checkout_sale(cart || jsonb_build_object('approval_id', granted), gen_random_uuid());
  select * into exception_row from public.sales_price_exceptions where invoice_id = invoice;
  if exception_row.approved_by <> current_setting('ash_test.admin_id')::uuid or exception_row.approval <> 'admin_code'
    or exception_row.list_price <> 100 or exception_row.final_amount <> 70 or exception_row.min_amount <> 80
    or exception_row.employee_id <> 'e0000000-0000-4000-8000-000000000002' then
    raise exception 'Exception audit is incomplete: %', to_jsonb(exception_row);
  end if;
  -- One approval covers one sale.
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, gen_random_uuid())',
    cart || jsonb_build_object('approval_id', granted)), 'ASH:below_minimum');

  perform pg_temp.admin();
  perform public.set_employee_override('e0000000-0000-4000-8000-000000000003', 'sales.below_minimum', true);
  perform pg_temp.cashier2();
  invoice := public.checkout_sale(cart, gen_random_uuid());
  if (select approval from public.sales_price_exceptions where invoice_id = invoice) <> 'permission' then
    raise exception 'Granted cashier exception was not recorded';
  end if;
end;
$$;

-- The last unit sells once.
do $$
declare
  cart jsonb := jsonb_build_object('price_list_id', (select amount from phase5 where name = 'retail'),
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('last'), 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '30')));
begin
  perform pg_temp.cashier1();
  perform public.checkout_sale(cart, gen_random_uuid());
  perform pg_temp.cashier2();
  perform pg_temp.expect_error(format('select public.checkout_sale(%L, gen_random_uuid())', cart),
    'ASH:insufficient_stock');
  if pg_temp.available(pg_temp.id_of('last')) <> 0 then raise exception 'Last unit stock is wrong'; end if;
end;
$$;

-- Own-shift edit and cancellation; the previous shift's invoices are locked.
do $$
declare
  retail numeric := (select amount from phase5 where name = 'retail');
  invoice uuid := pg_temp.id_of('split');
  cash_before numeric := pg_temp.account('cash');
  bank_before numeric := pg_temp.account('bank_transfer');
  fan_before numeric := pg_temp.available(pg_temp.id_of('fan'));
  saved public.sales_invoices;
begin
  perform pg_temp.cashier1();
  -- Edit: one fan at the technician price, paid in cash.
  perform public.revise_sale(invoice, jsonb_build_object('price_list_id', (select amount from phase5 where name = 'technician'),
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('fan'), 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '100'))), null, gen_random_uuid());
  select * into saved from public.sales_invoices where id = invoice;
  if saved.revision <> 1 or saved.total <> 90 or saved.change_due <> 10 then
    raise exception 'Revision totals are wrong: %', to_jsonb(saved);
  end if;
  if pg_temp.available(pg_temp.id_of('fan')) <> fan_before + 1 then raise exception 'Revision stock is wrong'; end if;
  if pg_temp.account('cash') - cash_before <> 90 - 180 or pg_temp.account('bank_transfer') - bank_before <> -50 then
    raise exception 'Revision funds are wrong';
  end if;
  if (select count(*) from public.sales_invoice_lines where invoice_id = invoice) <> 3 then
    raise exception 'Original lines were not kept';
  end if;
  perform pg_temp.expect_error(format('select public.cancel_sale(%L, %L, gen_random_uuid())', invoice, ' '),
    'ASH:reason_required');
  perform public.cancel_sale(invoice, 'Customer changed mind', gen_random_uuid());
  if pg_temp.available(pg_temp.id_of('fan')) <> fan_before + 2 or pg_temp.account('cash') <> cash_before - 180
    or (select status from public.sales_invoices where id = invoice) <> 'cancelled' then
    raise exception 'Cancellation did not reverse stock and money';
  end if;
  perform pg_temp.expect_error(format('select public.cancel_sale(%L, %L, gen_random_uuid())', invoice, 'again'),
    'ASH:invoice_cancelled');

  -- Close (one tap, no count) and open a new shift: the old invoices lock.
  invoice := public.checkout_sale(jsonb_build_object('price_list_id', retail,
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('fan'), 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('method', 'wallet', 'amount', '100'))), gen_random_uuid());
  perform public.close_shift(null, null, gen_random_uuid());
  perform public.open_shift(0, gen_random_uuid());
  perform pg_temp.expect_error(format('select public.cancel_sale(%L, %L, gen_random_uuid())', invoice, 'late'),
    'ASH:invoice_locked');
  -- Still readable for the receipt reprint.
  if not exists (select from public.sales_invoices where id = invoice) then
    raise exception 'Cashier cannot read an earlier invoice';
  end if;
  if exists (select from public.sales_line_costs) then raise exception 'A cashier can read costs'; end if;

  -- The administrator corrects history.
  perform pg_temp.admin();
  perform public.cancel_sale(invoice, 'Admin correction', gen_random_uuid());
  if (select count(*) from public.sales_invoice_revisions where invoice_id = invoice) <> 1 then
    raise exception 'Admin cancellation was not recorded';
  end if;
end;
$$;

-- The administrator reviews the opening difference.
do $$
declare
  entry uuid := (select id from public.cash_discrepancies where shift_id = pg_temp.id_of('shift1') and stage = 'opening');
  cash_before numeric := pg_temp.account('cash');
begin
  perform pg_temp.admin();
  perform pg_temp.expect_error(format('select public.review_cash_discrepancy(%L, %L, null, gen_random_uuid())',
    entry, 'dismiss'), 'ASH:note_required');
  perform public.review_cash_discrepancy(entry, 'settle', null, gen_random_uuid());
  if pg_temp.account('cash') - cash_before <> (select amount from phase5 where name = 'difference') then raise exception 'Settled difference was not posted'; end if;
  perform pg_temp.expect_error(format('select public.review_cash_discrepancy(%L, %L, %L, gen_random_uuid())',
    entry, 'dismiss', 'x'), 'ASH:already_reviewed');
  if (select balance from public.fund_balances() where account = 'cash') <> pg_temp.account('cash') then
    raise exception 'Fund balances disagree with movements';
  end if;
end;
$$;

reset role;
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
  -- Live invoices: lines add up to the total, payments to the total, costs to the stock taken.
  if exists (select from public.sales_invoices as invoice where invoice.status = 'final' and (
      invoice.total <> (select coalesce(sum(final_amount), 0) from public.sales_invoice_lines
        where invoice_id = invoice.id and revision = invoice.revision)
      or invoice.total <> (select coalesce(sum(amount), 0) from public.sales_payments
        where invoice_id = invoice.id and revision = invoice.revision))) then
    raise exception 'Invoice totals, lines and payments disagree';
  end if;
  if exists (select from public.sales_invoice_lines as line where line.kind = 'product'
      and line.quantity_base <> (select coalesce(sum(quantity), 0) from public.sales_line_costs where line_id = line.id)) then
    raise exception 'Cost allocations do not cover the quantity sold';
  end if;
  -- Money in from sales equals live payments (cancelled and replaced revisions net to zero).
  if (select coalesce(sum(amount), 0) from public.fund_movements where document_type = 'sales_invoice')
      <> (select coalesce(sum(payment.amount), 0) from public.sales_payments as payment
        join public.sales_invoices as invoice on invoice.id = payment.invoice_id
        where invoice.status = 'final' and payment.revision = invoice.revision) then
    raise exception 'Sales funds do not reconcile';
  end if;
end;
$$;

rollback;
select 'phase_5_pos passed' as result;
