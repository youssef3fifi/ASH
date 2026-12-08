-- Phase 3 acceptance checks. Run against the isolated development project
-- after the Phase 2 and Phase 3 migrations. The fixtures are rolled back.
begin;

insert into auth.users (id, email)
select 'c0000000-0000-4000-8000-000000000001', 'admin@phase3-test.invalid'
where not exists (select from public.employees where role = 'admin');
update auth.users set raw_app_meta_data =
  '{"ash_employee":{"display_name":"Test administrator","role":"admin"}}'
where id = 'c0000000-0000-4000-8000-000000000001';
set constraints auth.ash_provision_employee immediate;
select set_config('ash_test.admin_id', (select id::text from public.employees where role = 'admin'), true);
insert into auth.users (id, email, raw_app_meta_data) values
  ('c0000000-0000-4000-8000-000000000002', 'cashier@phase3-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Test cashier',
      'role', 'cashier', 'actor_id', current_setting('ash_test.admin_id'))));

create temporary table phase3 (name text primary key, id uuid) on commit drop;
grant all on phase3 to authenticated;

-- The cashier reads the catalog and quantities but cannot edit or see costs.
set local role authenticated;
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000002', true);
do $$
begin
  if (select count(*) from public.price_lists) <> 3 or (select count(*) from public.units) < 6 then
    raise exception 'Seeded price lists or units are missing';
  end if;
  begin
    perform public.save_product('{"name":"Cashier product","base_unit_id":1}');
    raise exception 'A cashier created a product';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.adjust_stock(gen_random_uuid(), null, 'in', 1, 'found', null, null, null, gen_random_uuid());
    raise exception 'A cashier adjusted stock without the permission';
  exception when insufficient_privilege then null;
  end;
end;
$$;

-- The administrator builds the catalog.
select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
do $$
declare
  piece smallint := (select id from public.units where code = 'piece');
  meter smallint := (select id from public.units where code = 'meter');
  roll smallint := (select id from public.units where code = 'roll');
  retail smallint := (select id from public.price_lists where code = 'retail');
  wholesale smallint := (select id from public.price_lists where code = 'wholesale');
  compressor uuid;
  cable uuid;
  serial_item uuid;
  variant uuid;
begin
  compressor := public.save_product(jsonb_build_object('name', 'Compressor 1.5 HP',
    'base_unit_id', piece, 'min_price', 2500,
    'prices', jsonb_build_object(retail::text, 3000, wholesale::text, 2700)));
  cable := public.save_product(jsonb_build_object('name', 'Cable 3x2.5', 'base_unit_id', meter,
    'units', jsonb_build_array(jsonb_build_object('unit_id', roll, 'factor', 100)),
    'prices', jsonb_build_object(retail::text, 25)));
  serial_item := public.save_product(jsonb_build_object('name', 'Inverter board',
    'base_unit_id', piece, 'serialized', true));
  insert into phase3 values ('compressor', compressor), ('cable', cable), ('serial', serial_item);

  if (select sku from public.products where id = compressor) !~ '^ASH-\d{5}$' then
    raise exception 'SKU was not generated';
  end if;
  if (select count(*) from public.product_price_history where product_id = compressor) <> 3 then
    raise exception 'Price history was not recorded';
  end if;
  -- A list price may sit below the minimum; the minimum guards checkout.
  perform public.save_product(jsonb_build_object('id', compressor, 'name', 'Compressor 1.5 HP',
    'base_unit_id', piece, 'min_price', 2800));
  if (select min_price from public.products where id = compressor) <> 2800 then
    raise exception 'Minimum price was not saved';
  end if;
  begin
    perform public.save_product(jsonb_build_object('name', 'Serial cable', 'base_unit_id', meter, 'serialized', true));
    raise exception 'A serialized product with a fractional unit was accepted';
  exception when others then
    if sqlerrm <> 'ASH:serialized_fractional_unit' then raise; end if;
  end;

  variant := public.create_variant(compressor, '1.5 HP', '3 HP');
  if (select variant_label from public.products where id = variant) <> '3 HP'
    or (select family_id from public.products where id = variant)
      is distinct from (select family_id from public.products where id = compressor)
    or (select sku from public.products where id = variant) = (select sku from public.products where id = compressor)
    or (select count(*) from public.product_prices where product_id = variant) <> 2 then
    raise exception 'Variant was not created with its own SKU and copied prices';
  end if;

  -- Barcodes: unique while active, one primary per product, old values kept.
  perform public.add_barcode(cable, roll, '6221234567890', 'manufacturer');
  perform public.add_barcode(cable, meter, null, 'primary');
  if (select value from public.barcodes where product_id = cable and kind = 'primary') !~ '^20\d{11}$' then
    raise exception 'Internal barcode was not generated';
  end if;
  begin
    perform public.add_barcode(compressor, piece, '6221234567890', 'manufacturer');
    raise exception 'A duplicate active barcode was accepted';
  exception when others then
    if sqlerrm <> 'ASH:barcode_conflict' then raise; end if;
  end;
  perform public.deactivate_barcode((select id from public.barcodes where value = '6221234567890'));
  perform public.add_barcode(compressor, piece, '6221234567890', 'alias');
  if (select count(*) from public.barcodes where value = '6221234567890') <> 2 then
    raise exception 'Barcode history was lost';
  end if;
end;
$$;

-- Acceptance 1: ten at EGP 2,000 and ten at EGP 2,400; twelve cost EGP 24,800.
do $$
declare
  compressor uuid := (select id from phase3 where name = 'compressor');
  key uuid := gen_random_uuid();
  first_operation uuid;
begin
  first_operation := public.record_opening_stock(compressor, null, 10, 2000, null, null, key);
  if public.record_opening_stock(compressor, null, 10, 2000, null, null, key) <> first_operation then
    raise exception 'A retried opening entry posted twice';
  end if;
  begin
    perform public.record_opening_stock(compressor, null, 11, 2000, null, null, key);
    raise exception 'A reused key with different input was accepted';
  exception when others then
    if sqlerrm <> 'ASH:idempotency_mismatch' then raise; end if;
  end;
  perform public.record_opening_stock(compressor, null, 10, 2400, null, null, gen_random_uuid());
  if (select available from public.stock_levels() where product_id = compressor) <> 20
    or (select stock_value from public.stock_levels() where product_id = compressor) <> 44000 then
    raise exception 'Opening stock totals are wrong';
  end if;
end;
$$;

reset role;
do $$
declare
  compressor public.products := (select item from public.products as item where id = (select id from phase3 where name = 'compressor'));
  operation uuid;
  cost numeric;
begin
  operation := (ash_private.begin_operation('sale', gen_random_uuid(), '{}')).operation_id;
  select sum(quantity * unit_cost) into cost
    from ash_private.take_stock(operation, compressor, 12, 'sale', 'available', null, null, null, null, null);
  if cost <> 24800 then raise exception 'FIFO cost was % instead of 24800', cost; end if;
  if ash_private.available_quantity(compressor.id) <> 8
    or (select sum(quantity_available * unit_cost) from public.stock_lots where product_id = compressor.id) <> 19200 then
    raise exception 'Remaining FIFO layers are wrong';
  end if;
  begin
    perform ash_private.take_stock(operation, compressor, 9, 'sale', 'available', null, null, null, null, null);
    raise exception 'Stock went negative';
  exception when others then
    if sqlerrm <> 'ASH:insufficient_stock' then raise; end if;
  end;
end;
$$;

-- Acceptance 2: open a 100 m roll, allocate 2.50 m, 97.50 m remain.
-- Serialized items reject fractional quantities and need their serials.
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
do $$
declare
  cable uuid := (select id from phase3 where name = 'cable');
  serial_item uuid := (select id from phase3 where name = 'serial');
  roll smallint := (select id from public.units where code = 'roll');
begin
  perform public.record_opening_stock(cable, roll, 1, 1500, null, null, gen_random_uuid());
  if (select unit_cost from public.stock_lots where product_id = cable) <> 15
    or (select available from public.stock_levels() where product_id = cable) <> 100 then
    raise exception 'Roll was not converted to metres';
  end if;
  begin
    perform public.record_opening_stock(serial_item, null, 1.5, 900, null, array['A1', 'A2'], gen_random_uuid());
    raise exception 'A fractional serialized quantity was accepted';
  exception when others then
    if sqlerrm <> 'ASH:fractional_serialized' then raise; end if;
  end;
  begin
    perform public.record_opening_stock(serial_item, null, 2, 900, null, array['A1'], gen_random_uuid());
    raise exception 'Serialized stock without every serial was accepted';
  exception when others then
    if sqlerrm <> 'ASH:serials_required' then raise; end if;
  end;
  perform public.record_opening_stock(serial_item, null, 2, 900, null, array['A1', 'A2'], gen_random_uuid());
  begin
    perform public.record_opening_stock(serial_item, null, 1, 900, null, array['a1'], gen_random_uuid());
    raise exception 'A duplicate serial was accepted';
  exception when others then
    if sqlerrm <> 'ASH:serial_exists' then raise; end if;
  end;
end;
$$;

reset role;
do $$
declare
  cable public.products := (select item from public.products as item where id = (select id from phase3 where name = 'cable'));
  serial_item public.products := (select item from public.products as item where id = (select id from phase3 where name = 'serial'));
  operation uuid := (ash_private.begin_operation('sale', gen_random_uuid(), '{}')).operation_id;
begin
  perform ash_private.take_stock(operation, cable, 2.5, 'sale', 'available', null, null, null, null, null);
  if ash_private.available_quantity(cable.id) <> 97.5 then raise exception 'Roll remainder is not 97.50 m'; end if;
  begin
    perform ash_private.take_stock(operation, serial_item, ash_private.base_quantity(serial_item, null, 0.5),
      'sale', 'available', null, array['A1'], null, null, null);
    raise exception 'A fractional serialized sale was accepted';
  exception when others then
    if sqlerrm <> 'ASH:fractional_serialized' then raise; end if;
  end;
  perform ash_private.take_stock(operation, serial_item, 1, 'sale', 'available', null, array['a2'], null, null, null);
  if (select quantity_available from public.stock_lots where product_id = serial_item.id and serial_number = 'A2') <> 0 then
    raise exception 'The named serial was not allocated';
  end if;
end;
$$;

-- Damaged stock leaves availability; only the administrator writes it off.
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
select public.set_employee_override('c0000000-0000-4000-8000-000000000002', 'inventory.adjust', true);
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000002', true);
do $$
declare cable uuid := (select id from phase3 where name = 'cable');
begin
  perform public.mark_damaged(cable, null, 7.5, 'Crushed end', null, gen_random_uuid());
  if (select available from public.stock_levels() where product_id = cable) <> 90
    or (select damaged from public.stock_levels() where product_id = cable) <> 7.5
    or (select stock_value from public.stock_levels() where product_id = cable) is not null then
    raise exception 'Damaged stock or cost hiding is wrong';
  end if;
  begin
    perform public.resolve_damaged(cable, null, 7.5, 'write_off', 'Scrap', null, gen_random_uuid());
    raise exception 'A cashier wrote off damaged stock';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.adjust_stock(cable, null, 'out', 1, 'other', '  ', null, null, gen_random_uuid());
    raise exception 'An adjustment without a reason note was accepted';
  exception when others then
    if sqlerrm <> 'ASH:invalid_reason' then raise; end if;
  end;
  perform public.adjust_stock(cable, null, 'out', 2, 'internal_use', null, null, null, gen_random_uuid());
end;
$$;
select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
select public.resolve_damaged((select id from phase3 where name = 'cable'), null, 5, 'write_off', 'Scrap', null, gen_random_uuid());
select public.resolve_damaged((select id from phase3 where name = 'cable'), null, 2.5, 'restore', 'Usable after cut', null, gen_random_uuid());

-- Acceptance 3: a sale during counting is reconciled, and the difference waits
-- for the administrator.
select set_config('request.jwt.claim.sub', 'c0000000-0000-4000-8000-000000000002', true);
do $$
declare
  compressor uuid := (select id from phase3 where name = 'compressor');
  counting uuid;
begin
  counting := public.start_inventory_count('partial', array[compressor], 'Shelf A');
  insert into phase3 values ('count', counting);
  begin
    perform public.start_inventory_count('partial', array[compressor], 'Overlap');
    raise exception 'A product entered two open counts';
  exception when others then
    if sqlerrm <> 'ASH:count_overlap' then raise; end if;
  end;
end;
$$;
reset role;
do $$
declare
  compressor public.products := (select item from public.products as item where id = (select id from phase3 where name = 'compressor'));
begin
  -- The counter sells two while the count is open.
  perform ash_private.take_stock((ash_private.begin_operation('sale', gen_random_uuid(), '{}')).operation_id,
    compressor, 2, 'sale', 'available', null, null, null, null, null);
end;
$$;
set local role authenticated;
do $$
declare
  compressor uuid := (select id from phase3 where name = 'compressor');
  counting uuid := (select id from phase3 where name = 'count');
begin
  -- Six remain after the sale; the counter finds five.
  perform public.record_count(counting, compressor, null, 5);
  if (select expected_quantity from public.inventory_count_lines where count_id = counting) <> 6
    or (select start_quantity from public.inventory_count_lines where count_id = counting) <> 8 then
    raise exception 'Count did not reconcile the sale made during counting';
  end if;
  begin
    perform public.approve_inventory_count(counting, gen_random_uuid());
    raise exception 'A cashier approved a count difference';
  exception when insufficient_privilege then null;
  end;
  if (select available from public.stock_levels() where product_id = compressor) <> 6 then
    raise exception 'Stock changed before approval';
  end if;
end;
$$;
select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
do $$
declare
  compressor uuid := (select id from phase3 where name = 'compressor');
  counting uuid := (select id from phase3 where name = 'count');
begin
  perform public.approve_inventory_count(counting, gen_random_uuid());
  if (select available from public.stock_levels() where product_id = compressor) <> 5
    or (select applied_difference from public.inventory_count_lines where count_id = counting) <> -1
    or (select status from public.inventory_counts where id = counting) <> 'approved' then
    raise exception 'Approved count was not applied';
  end if;
  -- Opening stock creates no supplier debt: it posts only opening lots and movements.
  if exists (select from public.inventory_movements as movement
      join public.stock_operations as operation on operation.id = movement.operation_id
      where operation.kind in ('opening', 'opening_import')
        and (movement.kind <> 'opening' or movement.document_type is not null)) then
    raise exception 'Opening stock posted outside the opening ledger';
  end if;
end;
$$;

-- Excel import is all-or-nothing and can create products as it goes.
set local role authenticated;
select set_config('request.jwt.claim.sub', current_setting('ash_test.admin_id'), true);
do $$
declare
  compressor uuid := (select id from phase3 where name = 'compressor');
  piece smallint := (select id from public.units where code = 'piece');
  before_count bigint := (select count(*) from public.products);
begin
  begin
    perform public.import_opening_stock(jsonb_build_array(
      jsonb_build_object('row', 2, 'product', jsonb_build_object('name', 'Capacitor 35uF', 'base_unit_id', piece),
        'quantity', 30, 'unit_cost', 40),
      jsonb_build_object('row', 3, 'product_id', compressor, 'quantity', -1, 'unit_cost', 2000)), gen_random_uuid());
    raise exception 'An import with a bad row was accepted';
  exception when others then
    if sqlerrm <> 'ASH:invalid_quantity' then raise; end if;
  end;
  if (select count(*) from public.products) <> before_count then
    raise exception 'A rejected import left products behind';
  end if;
  perform public.import_opening_stock(jsonb_build_array(
    jsonb_build_object('row', 2, 'product', jsonb_build_object('name', 'Capacitor 35uF', 'base_unit_id', piece),
      'quantity', 30, 'unit_cost', 40),
    jsonb_build_object('row', 3, 'product_id', compressor, 'quantity', 1, 'unit_cost', 2500)), gen_random_uuid());
  if (select available from public.stock_levels() as level join public.products as item on item.id = level.product_id
      where item.name = 'Capacitor 35uF') <> 30 then
    raise exception 'Imported stock is missing';
  end if;
end;
$$;

-- Handoff reconciliation: every lot balance equals its movement history.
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
end;
$$;

rollback;
select 'phase_3_product_and_inventory passed' as result;
