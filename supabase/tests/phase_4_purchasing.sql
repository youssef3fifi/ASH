-- Phase 4 acceptance checks. Run against the isolated development project
-- after the Phase 2, 3 and 4 migrations. The fixtures are rolled back.
begin;

insert into auth.users (id, email)
select 'd0000000-0000-4000-8000-000000000001', 'admin@phase4-test.invalid'
where not exists (select from public.employees where role = 'admin');
update auth.users set raw_app_meta_data =
  '{"ash_employee":{"display_name":"Test administrator","role":"admin"}}'
where id = 'd0000000-0000-4000-8000-000000000001';
set constraints auth.ash_provision_employee immediate;
select set_config('ash_test.admin_id', (select id::text from public.employees where role = 'admin'), true);
insert into auth.users (id, email, raw_app_meta_data) values
  ('d0000000-0000-4000-8000-000000000002', 'cashier@phase4-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Test cashier',
      'role', 'cashier', 'actor_id', current_setting('ash_test.admin_id'))));

create temporary table phase4 (name text primary key, id uuid) on commit drop;
grant all on phase4 to authenticated;

-- Runs a statement and requires it to fail with the given ASH code.
create function pg_temp.expect_error(statement text, code text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Expected % but the statement succeeded: %', code, statement;
exception when others then
  if sqlerrm <> code then raise; end if;
end;
$$;

create function pg_temp.payable(target uuid) returns numeric language sql as
  $$ select payable from public.supplier_balances(null) where supplier_id = target $$;
create function pg_temp.credit(target uuid) returns numeric language sql as
  $$ select credit from public.supplier_balances(null) where supplier_id = target $$;

-- The cashier cannot see suppliers or purchases, or buy.
set local role authenticated;
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
do $$
begin
  perform pg_temp.expect_error($s$select public.save_supplier('{"name":"Cashier supplier","phone":"01000000000"}')$s$,
    'ASH:forbidden');
  perform pg_temp.expect_error($s$select public.confirm_purchase('{"lines":[{}]}', gen_random_uuid())$s$,
    'ASH:forbidden');
end;
$$;

select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
do $$
declare
  piece smallint := (select id from public.units where code = 'piece');
  meter smallint := (select id from public.units where code = 'meter');
  roll smallint := (select id from public.units where code = 'roll');
  retail smallint := (select id from public.price_lists where code = 'retail');
begin
  insert into phase4 values
    ('supplier', public.save_supplier('{"name":"El Nour Trading","company":"El Nour","phone":"0100 123 4567"}')),
    ('no_phone', public.save_supplier('{"name":"Walk-in seller"}')),
    ('capacitor', public.save_product(jsonb_build_object('name', 'Capacitor 35uF', 'base_unit_id', piece,
      'prices', jsonb_build_object(retail::text, 120)))),
    ('filter', public.save_product(jsonb_build_object('name', 'Drier filter', 'base_unit_id', piece))),
    ('cable', public.save_product(jsonb_build_object('name', 'Copper pipe 1/4', 'base_unit_id', meter,
      'units', jsonb_build_array(jsonb_build_object('unit_id', roll, 'factor', 15))))),
    ('board', public.save_product(jsonb_build_object('name', 'Control board', 'base_unit_id', piece,
      'serialized', true)));
  if (select phone from public.suppliers where id = (select id from phase4 where name = 'supplier')) <> '01001234567' then
    raise exception 'Supplier phone was not normalized';
  end if;
end;
$$;

-- Unpaid purchases need a traceable creditor: a supplier with a phone.
do $$
declare
  filter uuid := (select id from phase4 where name = 'filter');
  line jsonb := jsonb_build_array(jsonb_build_object('product_id', filter, 'quantity', 1, 'unit_price', 50));
begin
  perform pg_temp.expect_error(format('select public.confirm_purchase(%L, gen_random_uuid())',
    jsonb_build_object('supplier_label', 'Someone', 'lines', line)), 'ASH:creditor_required');
  perform pg_temp.expect_error(format('select public.confirm_purchase(%L, gen_random_uuid())',
    jsonb_build_object('supplier_id', (select id from phase4 where name = 'no_phone'), 'lines', line)),
    'ASH:creditor_phone_required');
  perform pg_temp.expect_error(format('select public.confirm_purchase(%L, gen_random_uuid())',
    jsonb_build_object('new_supplier', jsonb_build_object('name', 'Quick'), 'lines', line)),
    'ASH:creditor_phone_required');
  -- A quick supplier with name and phone is enough.
  insert into phase4 values ('quick_invoice', public.confirm_purchase(
    jsonb_build_object('new_supplier', jsonb_build_object('name', 'Abu Ali', 'phone', '01111111111'), 'lines', line),
    gen_random_uuid()));
  if (select status from public.purchase_invoices where id = (select id from phase4 where name = 'quick_invoice')) <> 'unpaid'
    or not exists (select from public.suppliers where name = 'Abu Ali' and phone = '01111111111') then
    raise exception 'Quick supplier purchase was not recorded as unpaid';
  end if;
  -- A paid purchase needs no registered supplier.
  perform public.confirm_purchase(jsonb_build_object('supplier_label', 'Market stall', 'lines', line,
    'payment', jsonb_build_object('method', 'cash', 'cash_source', 'drawer')), gen_random_uuid());
end;
$$;

-- Acceptance 1: one order received in two deliveries, each on its own invoice.
do $$
declare
  supplier uuid := (select id from phase4 where name = 'supplier');
  capacitor uuid := (select id from phase4 where name = 'capacitor');
  cable uuid := (select id from phase4 where name = 'cable');
  roll smallint := (select id from public.units where code = 'roll');
  purchase_order uuid;
  capacitor_line bigint;
  cable_line bigint;
  first_invoice uuid;
  second_invoice uuid;
  key uuid := gen_random_uuid();
  first_payload jsonb;
begin
  purchase_order := public.create_purchase_order(jsonb_build_object('supplier_id', supplier, 'lines', jsonb_build_array(
    jsonb_build_object('product_id', capacitor, 'quantity', 10, 'expected_price', 50),
    jsonb_build_object('product_id', cable, 'unit_id', roll, 'quantity', 2, 'expected_price', 900))), gen_random_uuid());
  select id into capacitor_line from public.purchase_order_lines where order_id = purchase_order and product_id = capacitor;
  select id into cable_line from public.purchase_order_lines where order_id = purchase_order and product_id = cable;
  if (select quantity_base from public.purchase_order_lines where id = cable_line) <> 30 then
    raise exception 'Order quantity was not converted to metres';
  end if;

  -- Delivery 1: 4 capacitors and one roll, paid in cash from the owner's pocket.
  -- Invoice discount 40 and transport 60 spread over the item costs.
  first_payload := jsonb_build_object('supplier_id', supplier, 'order_id', purchase_order,
    'supplier_invoice_number', 'N-778', 'discount', 40, 'transport_cost', 60, 'freight_treatment', 'inventory',
    'lines', jsonb_build_array(
      jsonb_build_object('product_id', capacitor, 'order_line_id', capacitor_line, 'quantity', 4, 'unit_price', 50),
      jsonb_build_object('product_id', cable, 'order_line_id', cable_line, 'unit_id', roll, 'quantity', 1,
        'unit_price', 900, 'line_discount', 100)),
    'payment', jsonb_build_object('method', 'cash', 'cash_source', 'owner'));
  first_invoice := public.confirm_purchase(first_payload, key);
  -- Acceptance 2b: the repeated paid receipt posts once.
  if public.confirm_purchase(first_payload, key) <> first_invoice then
    raise exception 'A repeated receipt created a second invoice';
  end if;
  perform pg_temp.expect_error(format('select public.confirm_purchase(%L, %L)',
    first_payload || '{"discount": 0}', key), 'ASH:idempotency_mismatch');
  if (select count(*) from public.purchase_invoices where operation_id =
        (select operation_id from public.purchase_invoices where id = first_invoice)) <> 1
    or (select count(*) from public.supplier_payments where invoice_id = first_invoice) <> 1
    or (select count(*) from public.inventory_movements where document_id = first_invoice) <> 2
    or (select count(*) from public.fund_movements where document_id =
        (select id from public.supplier_payments where invoice_id = first_invoice)) <> 2 then
    raise exception 'The repeated paid receipt moved stock or funds twice';
  end if;
  -- items 200 + 800 = 1000; discount 40 -> 8 and 32; transport 60 -> 12 and 48.
  if (select total from public.purchase_invoices where id = first_invoice) <> 1020
    or (select status from public.purchase_invoices where id = first_invoice) <> 'paid'
    or (select unit_cost from public.purchase_invoice_lines where invoice_id = first_invoice and product_id = capacitor) <> 51
    or (select unit_cost from public.purchase_invoice_lines where invoice_id = first_invoice and product_id = cable) <> 54.4
    or (select sum(landed_amount) from public.purchase_invoice_lines where invoice_id = first_invoice) <> 1020 then
    raise exception 'Discount and transport were not spread over the item costs';
  end if;
  -- Owner cash in, supplier payment out: the drawer nets to zero.
  if (select sum(amount) from public.fund_movements where account = 'cash' and document_id =
      (select id from public.supplier_payments where invoice_id = first_invoice)) <> 0
    or not exists (select from public.fund_movements where kind = 'owner_deposit' and amount = 1020) then
    raise exception 'Owner-paid cash was not recorded';
  end if;

  -- Receiving more than ordered is refused.
  perform pg_temp.expect_error(format('select public.confirm_purchase(%L, gen_random_uuid())',
    jsonb_build_object('supplier_id', supplier, 'order_id', purchase_order, 'lines', jsonb_build_array(
      jsonb_build_object('product_id', capacitor, 'order_line_id', capacitor_line, 'quantity', 7, 'unit_price', 50)))),
    'ASH:order_exceeded');

  -- Delivery 2: the rest, unpaid, freight as a separate expense.
  second_invoice := public.confirm_purchase(jsonb_build_object('supplier_id', supplier, 'order_id', purchase_order,
    'shipping_cost', 30, 'freight_treatment', 'expense',
    'lines', jsonb_build_array(
      jsonb_build_object('product_id', capacitor, 'order_line_id', capacitor_line, 'quantity', 6, 'unit_price', 50),
      jsonb_build_object('product_id', cable, 'order_line_id', cable_line, 'unit_id', roll, 'quantity', 1,
        'unit_price', 900))), gen_random_uuid());
  if (select status from public.purchase_orders where id = purchase_order) <> 'received'
    or (select total from public.purchase_invoices where id = second_invoice) <> 1230
    or (select unit_cost from public.purchase_invoice_lines where invoice_id = second_invoice and product_id = capacitor) <> 50 then
    raise exception 'Second delivery did not complete the order with freight as an expense';
  end if;
  -- Both invoices reconcile to actual stock.
  if (select available from public.stock_levels() where product_id = capacitor) <> 10
    or (select available from public.stock_levels() where product_id = cable) <> 30
    or exists (select from public.purchase_invoice_lines as line
      where line.invoice_id in (first_invoice, second_invoice)
        and line.quantity_base <> (select sum(quantity_received) from public.stock_lots where purchase_line_id = line.id)) then
    raise exception 'Invoices do not reconcile to stock';
  end if;
  if pg_temp.payable(supplier) <> 1230 then
    raise exception 'Supplier payable is wrong';
  end if;
  insert into phase4 values ('order', purchase_order), ('first', first_invoice), ('second', second_invoice);
end;
$$;

-- Acceptance 2a: no partial payment of an invoice.
do $$
declare
  second_invoice uuid := (select id from phase4 where name = 'second');
begin
  perform pg_temp.expect_error(format('select public.pay_purchase_invoice(%L, %L, gen_random_uuid())',
    second_invoice, '{}'), 'ASH:payment_method_required');
  perform pg_temp.expect_error(format('select public.pay_purchase_invoice(%L, %L, gen_random_uuid())',
    second_invoice, '{"method":"cash"}'), 'ASH:cash_source_required');
  perform pg_temp.expect_error(format('select public.pay_purchase_invoice(%L, %L, gen_random_uuid())',
    second_invoice, '{"credit_used":"100","method":"bank_transfer"}'), 'ASH:insufficient_credit');
  perform pg_temp.expect_error(format('select public.pay_purchase_invoice(%L, %L, gen_random_uuid())',
    (select id from phase4 where name = 'first'), '{"method":"bank_transfer"}'), 'ASH:already_paid');
end;
$$;

-- Acceptance 3: a correction cannot invalidate stock already used; history kept.
do $$
declare
  capacitor uuid := (select id from phase4 where name = 'capacitor');
  second_invoice uuid := (select id from phase4 where name = 'second');
  quick_invoice uuid := (select id from phase4 where name = 'quick_invoice');
  quick_line bigint := (select id from public.purchase_invoice_lines where invoice_id = quick_invoice);
  retail_before numeric := (select price from public.product_prices where product_id = capacitor);
begin
  perform public.correct_purchase_invoice(second_invoice, '{"supplier_invoice_number":"N-779"}', 'Typo', gen_random_uuid());
  if (select revision from public.purchase_invoices where id = second_invoice) <> 1
    or (select before ->> 'supplier_invoice_number' from public.purchase_invoice_revisions where invoice_id = second_invoice) is not null
    or (select after ->> 'supplier_invoice_number' from public.purchase_invoice_revisions where invoice_id = second_invoice) <> 'N-779' then
    raise exception 'Header correction history is missing';
  end if;
  perform pg_temp.expect_error(format('select public.correct_purchase_invoice(%L, %L, %L, gen_random_uuid())',
    (select id from phase4 where name = 'first'), '{"discount":0}', 'x'), 'ASH:invoice_paid');
  -- Five capacitors leave stock (FIFO: four from the first invoice, one from
  -- the second), so the second invoice's stock is used. The quick invoice is untouched.
  perform public.adjust_stock(capacitor, null, 'out', 5, 'internal_use', null, null, null, gen_random_uuid());
  perform pg_temp.expect_error(format('select public.correct_purchase_invoice(%L, %L, %L, gen_random_uuid())',
    second_invoice, '{"discount":10}', 'x'), 'ASH:stock_already_used');
  perform public.correct_purchase_invoice(quick_invoice,
    jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('id', quick_line, 'unit_price', 45))),
    'Supplier price was 45', gen_random_uuid());
  if (select total from public.purchase_invoices where id = quick_invoice) <> 45
    or (select unit_cost from public.stock_lots where purchase_line_id = quick_line) <> 45
    or pg_temp.payable((select supplier_id from public.purchase_invoices where id = quick_invoice)) <> 45 then
    raise exception 'Cost correction on untouched stock did not apply';
  end if;
  -- Purchase costs never change sale prices.
  if (select price from public.product_prices where product_id = capacitor) <> retail_before then
    raise exception 'A purchase changed a sale price';
  end if;
end;
$$;

-- Returns, supplier credit, paying with credit, and warranty claims.
do $$
declare
  supplier uuid := (select id from phase4 where name = 'supplier');
  capacitor uuid := (select id from phase4 where name = 'capacitor');
  board uuid := (select id from phase4 where name = 'board');
  second_invoice uuid := (select id from phase4 where name = 'second');
  capacitor_line bigint := (select id from public.purchase_invoice_lines where invoice_id = second_invoice and product_id = capacitor);
  board_invoice uuid;
  board_line bigint;
  returned uuid;
  claim uuid;
begin
  perform pg_temp.expect_error(format('select public.return_purchase(%L, %L, gen_random_uuid())', second_invoice,
    jsonb_build_object('settlement', 'refund', 'refund_method', 'cash', 'reason', 'Wrong spec',
      'lines', jsonb_build_array(jsonb_build_object('line_id', capacitor_line, 'quantity', 2)))), 'ASH:refund_unpaid');
  returned := public.return_purchase(second_invoice, jsonb_build_object('settlement', 'credit', 'reason', 'Wrong spec',
    'lines', jsonb_build_array(jsonb_build_object('line_id', capacitor_line, 'quantity', 2))), gen_random_uuid());
  if (select amount from public.purchase_returns where id = returned) <> 100
    or pg_temp.credit(supplier) <> 100
    or (select available from public.stock_levels() where product_id = capacitor) <> 3 then
    raise exception 'Return for supplier credit was not posted';
  end if;
  -- More than the line still holds is refused.
  perform pg_temp.expect_error(format('select public.return_purchase(%L, %L, gen_random_uuid())', second_invoice,
    jsonb_build_object('settlement', 'credit', 'reason', 'x',
      'lines', jsonb_build_array(jsonb_build_object('line_id', capacitor_line, 'quantity', 4)))), 'ASH:insufficient_returnable');

  -- Pay the whole invoice: 100 credit plus 1,130 by bank transfer.
  perform public.pay_purchase_invoice(second_invoice,
    '{"credit_used":"100","method":"bank_transfer","reference":"TRX-1"}', gen_random_uuid());
  if pg_temp.payable(supplier) <> 0 or pg_temp.credit(supplier) <> 0
    or (select amount from public.supplier_payments where invoice_id = second_invoice) <> 1130
    or (select sum(amount) from public.fund_movements where account = 'bank_transfer') <> -1130 then
    raise exception 'Paying with credit did not settle the invoice';
  end if;

  -- Serialized board: claim, reject (comes back damaged), claim again, replace.
  board_invoice := public.confirm_purchase(jsonb_build_object('supplier_id', supplier, 'lines', jsonb_build_array(
    jsonb_build_object('product_id', board, 'quantity', 2, 'unit_price', 700, 'serials', jsonb_build_array('B-1', 'B-2')))),
    gen_random_uuid());
  board_line := (select id from public.purchase_invoice_lines where invoice_id = board_invoice);
  perform public.mark_damaged(board, null, 1, 'Dead on arrival', array['B-1'], gen_random_uuid());
  claim := public.return_purchase(board_invoice, jsonb_build_object('settlement', 'claim', 'reason', 'Warranty',
    'lines', jsonb_build_array(jsonb_build_object('line_id', board_line, 'quantity', 1, 'bucket', 'damaged',
      'serials', jsonb_build_array('B-1')))), gen_random_uuid());
  if (select damaged from public.stock_levels() where product_id = board) <> 0
    or (select status from public.purchase_returns where id = claim) <> 'claim_open' then
    raise exception 'Warranty claim did not take the damaged unit out';
  end if;
  perform public.resolve_purchase_claim(claim, 'rejected', null, null, 'Supplier refused', gen_random_uuid());
  if (select damaged from public.stock_levels() where product_id = board) <> 1
    or (select status from public.purchase_returns where id = claim) <> 'claim_rejected' then
    raise exception 'Rejected claim did not return the unit as damaged';
  end if;
  perform pg_temp.expect_error(format('select public.resolve_purchase_claim(%L, %L, null, null, null, gen_random_uuid())',
    claim, 'credited'), 'ASH:claim_closed');
  claim := public.return_purchase(board_invoice, jsonb_build_object('settlement', 'claim', 'reason', 'Warranty again',
    'lines', jsonb_build_array(jsonb_build_object('line_id', board_line, 'quantity', 1, 'bucket', 'damaged',
      'serials', jsonb_build_array('B-1')))), gen_random_uuid());
  perform public.resolve_purchase_claim(claim, 'replaced', null,
    jsonb_build_object((select id from public.purchase_return_lines where return_id = claim)::text, jsonb_build_array('B-9')),
    null, gen_random_uuid());
  if (select available from public.stock_levels() where product_id = board) <> 2
    or not exists (select from public.stock_lots where serial_number = 'B-9' and purchase_line_id = board_line
      and unit_cost = 700) then
    raise exception 'Replacement unit was not received at the original cost';
  end if;
  insert into phase4 values ('board_invoice', board_invoice);
end;
$$;

-- Opening balances and statements.
do $$
declare
  supplier uuid := (select id from phase4 where name = 'supplier');
  opening_invoice uuid;
begin
  perform public.record_supplier_opening(supplier, 'credit', 75, 'Old credit', gen_random_uuid());
  perform public.record_supplier_opening(supplier, 'payable', 500, 'Old debt', gen_random_uuid());
  select id into opening_invoice from public.purchase_invoices where supplier_id = supplier and kind = 'opening';
  if (select payable from public.supplier_balances(null) where supplier_id = supplier) <> 1900
    or (select credit from public.supplier_balances(null) where supplier_id = supplier) <> 75 then
    raise exception 'Opening balances are wrong';
  end if;
  perform public.pay_purchase_invoice(opening_invoice, '{"credit_used":"75","method":"cash","cash_source":"drawer"}',
    gen_random_uuid());
  if (select payable from public.supplier_balances(null) where supplier_id = supplier) <> 1400
    or (select credit from public.supplier_balances(null) where supplier_id = supplier) <> 0 then
    raise exception 'Opening payable was not paid';
  end if;
  if (select payable from public.supplier_balances('2000-01-01') where supplier_id = supplier) <> 0 then
    raise exception 'Statement opening balance is wrong';
  end if;
end;
$$;

-- The cashier sees none of it.
select set_config('request.jwt.claim.sub', 'd0000000-0000-4000-8000-000000000002', true);
do $$
begin
  if exists (select from public.suppliers) or exists (select from public.purchase_invoices)
    or exists (select from public.supplier_ledger) or exists (select from public.fund_movements) then
    raise exception 'A cashier can read purchasing data';
  end if;
  perform pg_temp.expect_error('select * from public.supplier_balances(null)', 'ASH:forbidden');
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
  if exists (select from public.stock_lots where quantity_available < 0 or quantity_damaged < 0) then
    raise exception 'Negative stock exists';
  end if;
  -- Every payment's money matches its funds movements.
  if exists (select from public.supplier_payments as payment
      where payment.amount <> -(select coalesce(sum(amount), 0) from public.fund_movements
        where document_id = payment.id and kind = 'supplier_payment')) then
    raise exception 'Payments and funds movements disagree';
  end if;
end;
$$;

rollback;
select 'phase_4_purchasing passed' as result;
