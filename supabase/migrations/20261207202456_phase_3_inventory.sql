-- Phase 3 inventory: stock lots (FIFO layers and serials), the append-only
-- movement ledger, opening stock, adjustments, damaged stock and counts.
--
-- Quantities are stored in the product's base unit with two decimals.
-- Costs are stored per base unit with four decimals. Available and damaged
-- quantities live on the lot; every change also writes a movement, so lot
-- balances can always be rebuilt from the ledger.
--
-- Every command locks the product row first, so concurrent sales, counts and
-- adjustments on one product run one at a time and stock never goes negative.

create table public.stock_operations (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  actor_id uuid references public.employees (id),
  idempotency_key uuid not null,
  request jsonb not null,
  created_at timestamptz not null default now(),
  unique (actor_id, kind, idempotency_key)
);

create table public.stock_lots (
  id uuid primary key default gen_random_uuid(),
  sequence bigint generated always as identity,
  product_id uuid not null references public.products (id),
  operation_id uuid not null references public.stock_operations (id),
  source text not null check (source in ('opening', 'purchase', 'adjustment', 'count', 'return')),
  received_at timestamptz not null default now(),
  unit_cost numeric(14, 4) not null check (unit_cost >= 0),
  quantity_received numeric(14, 2) not null check (quantity_received > 0),
  quantity_available numeric(14, 2) not null check (quantity_available >= 0),
  quantity_damaged numeric(14, 2) not null default 0 check (quantity_damaged >= 0),
  serial_number text check (serial_number ~ '^[!-~]{1,64}$'),
  expires_on date,
  check (quantity_available + quantity_damaged <= quantity_received),
  check (serial_number is null or quantity_received = 1)
);
create unique index stock_lots_unique_serial on public.stock_lots (product_id, upper(serial_number))
  where serial_number is not null;
create index stock_lots_fifo_idx on public.stock_lots (product_id, received_at, sequence);
create index stock_lots_operation_idx on public.stock_lots (operation_id);

create table public.inventory_counts (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('full', 'partial')),
  status text not null default 'open' check (status in ('open', 'approved', 'cancelled')),
  note text check (length(note) <= 500),
  started_by uuid not null references public.employees (id),
  started_at timestamptz not null default now(),
  closed_by uuid references public.employees (id),
  closed_at timestamptz,
  check ((status = 'open') = (closed_at is null))
);
create index inventory_counts_status_idx on public.inventory_counts (status, started_at desc);
create index inventory_counts_started_by_idx on public.inventory_counts (started_by);
create index inventory_counts_closed_by_idx on public.inventory_counts (closed_by);

-- expected_quantity is the available stock at the moment the line was counted,
-- read under the product lock, so sales before that moment are already
-- reflected and sales after it do not create a false difference.
create table public.inventory_count_lines (
  count_id uuid not null references public.inventory_counts (id),
  product_id uuid not null references public.products (id),
  open boolean not null default true,
  start_quantity numeric(14, 2) not null,
  counted_quantity numeric(14, 2) check (counted_quantity >= 0),
  expected_quantity numeric(14, 2),
  counted_at timestamptz,
  counted_by uuid references public.employees (id),
  applied_difference numeric(14, 2),
  primary key (count_id, product_id),
  check ((counted_quantity is null) = (counted_at is null))
);
create unique index inventory_count_lines_one_open on public.inventory_count_lines (product_id) where open;
create index inventory_count_lines_product_idx on public.inventory_count_lines (product_id);
create index inventory_count_lines_counted_by_idx on public.inventory_count_lines (counted_by);

create table public.inventory_movements (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  operation_id uuid not null references public.stock_operations (id),
  product_id uuid not null references public.products (id),
  lot_id uuid not null references public.stock_lots (id),
  kind text not null check (kind in ('opening', 'purchase', 'purchase_return', 'sale', 'sale_return',
    'adjustment', 'damage', 'damage_restore', 'write_off', 'count', 'custody_issue', 'custody_return')),
  bucket text not null check (bucket in ('available', 'damaged')),
  quantity numeric(14, 2) not null check (quantity <> 0),
  unit_cost numeric(14, 4) not null,
  reason text check (reason in ('found', 'lost', 'correction', 'internal_use', 'other')),
  note text check (length(note) <= 500),
  count_id uuid references public.inventory_counts (id),
  document_type text,
  document_id uuid,
  actor_id uuid references public.employees (id)
);
create index inventory_movements_product_idx on public.inventory_movements (product_id, id desc);
create index inventory_movements_lot_idx on public.inventory_movements (lot_id);
create index inventory_movements_operation_idx on public.inventory_movements (operation_id);
create index inventory_movements_count_idx on public.inventory_movements (count_id);
create index inventory_movements_actor_idx on public.inventory_movements (actor_id);
create index inventory_movements_document_idx on public.inventory_movements (document_type, document_id);
create index stock_operations_actor_idx on public.stock_operations (actor_id);

-- Returns the existing operation when the same request is retried with the
-- same key, so a double-submitted form never posts stock twice.
create function ash_private.begin_operation(operation_kind text, key uuid, request jsonb,
  out operation_id uuid, out replay boolean)
language plpgsql security definer set search_path = ''
as $$
declare previous jsonb;
begin
  if key is null then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  insert into public.stock_operations (kind, actor_id, idempotency_key, request)
  values (operation_kind, auth.uid(), key, request)
  on conflict (actor_id, kind, idempotency_key) do nothing
  returning id into operation_id;
  replay := operation_id is null;
  if replay then
    select id, stock_operations.request into operation_id, previous from public.stock_operations
      where actor_id is not distinct from auth.uid() and kind = operation_kind and idempotency_key = key;
    if previous is distinct from request then
      raise exception 'ASH:idempotency_mismatch' using errcode = 'P0001';
    end if;
  end if;
end;
$$;

create function ash_private.lock_product(target_product uuid)
returns public.products language plpgsql security definer set search_path = ''
as $$
declare locked public.products;
begin
  select * into locked from public.products where id = target_product for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  return locked;
end;
$$;

-- Converts a quantity in any of the product's units to base units.
create function ash_private.base_quantity(item public.products, unit smallint, amount numeric)
returns numeric language plpgsql stable security definer set search_path = ''
as $$
declare
  unit_factor numeric;
  converted numeric;
begin
  select factor into unit_factor from public.product_units
    where product_id = item.id and unit_id = coalesce(unit, item.base_unit_id);
  if unit_factor is null then raise exception 'ASH:invalid_unit' using errcode = 'P0001'; end if;
  if amount is null or amount <= 0 then raise exception 'ASH:invalid_quantity' using errcode = 'P0001'; end if;
  converted := amount * unit_factor;
  if converted <> round(converted, 2) or converted > 999999999 then
    raise exception 'ASH:invalid_quantity' using errcode = 'P0001';
  end if;
  if item.serialized and converted <> trunc(converted) then
    raise exception 'ASH:fractional_serialized' using errcode = 'P0001';
  end if;
  return converted;
end;
$$;

create function ash_private.base_cost(item public.products, unit smallint, cost numeric)
returns numeric language sql stable security definer set search_path = ''
as $$
  select round(cost / factor, 4) from public.product_units
    where product_id = item.id and unit_id = coalesce(unit, item.base_unit_id);
$$;

create function ash_private.latest_cost(target_product uuid)
returns numeric language sql stable security definer set search_path = ''
as $$
  select coalesce((select unit_cost from public.stock_lots where product_id = target_product
    order by received_at desc, sequence desc limit 1), 0);
$$;

create function ash_private.clean_serials(serials text[])
returns text[] language plpgsql immutable set search_path = ''
as $$
declare cleaned text[];
begin
  select array_agg(distinct upper(btrim(serial))) into cleaned
    from unnest(coalesce(serials, '{}')) as serial where btrim(serial) <> '';
  if coalesce(cardinality(cleaned), 0) <> coalesce(cardinality(array_remove(serials, '')), 0) then
    raise exception 'ASH:duplicate_serial' using errcode = 'P0001';
  end if;
  return coalesce(cleaned, '{}');
end;
$$;

-- Adds stock as one new lot, or one lot per serial number. The caller holds the product lock.
create function ash_private.receive_stock(operation uuid, item public.products, amount numeric,
  cost numeric, lot_source text, movement_kind text, serials text[], expires date,
  movement_reason text, movement_note text, counted_in uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  serial text;
  created uuid;
begin
  if cost is null or cost < 0 then raise exception 'ASH:invalid_cost' using errcode = 'P0001'; end if;
  if item.serialized then
    serials := ash_private.clean_serials(serials);
    if cardinality(serials) <> amount then
      raise exception 'ASH:serials_required' using errcode = 'P0001';
    end if;
  elsif cardinality(serials) > 0 then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  for serial in select unnest(case when item.serialized then serials else array[null::text] end) loop
    insert into public.stock_lots (product_id, operation_id, source, unit_cost, quantity_received,
      quantity_available, serial_number, expires_on)
    values (item.id, operation, lot_source, cost, case when item.serialized then 1 else amount end,
      case when item.serialized then 1 else amount end, serial,
      case when item.tracks_expiry then expires end)
    returning id into created;
    insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity,
      unit_cost, reason, note, count_id, actor_id)
    values (operation, item.id, created, movement_kind, 'available',
      case when item.serialized then 1 else amount end, cost, movement_reason, movement_note,
      counted_in, auth.uid());
  end loop;
exception when unique_violation then
  raise exception 'ASH:serial_exists' using errcode = '23505';
end;
$$;

-- Takes stock from a bucket, oldest lot first (FIFO), or the named serials.
-- With to_bucket set, the quantity moves into that bucket of the same lot
-- (damage and restore) instead of leaving stock. Returns the allocated lots
-- and costs, which later phases store as the cost of goods sold.
create function ash_private.take_stock(operation uuid, item public.products, amount numeric,
  movement_kind text, from_bucket text, to_bucket text, serials text[],
  movement_reason text, movement_note text, counted_in uuid,
  source_type text default null, source_id uuid default null)
returns table (lot_id uuid, quantity numeric, unit_cost numeric)
language plpgsql security definer set search_path = ''
as $$
declare
  lot public.stock_lots;
  remaining numeric := amount;
  portion numeric;
  wanted text[];
begin
  if from_bucket not in ('available', 'damaged') or to_bucket is not distinct from from_bucket then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  if item.serialized then
    wanted := ash_private.clean_serials(serials);
    if cardinality(wanted) <> amount then
      raise exception 'ASH:serials_required' using errcode = 'P0001';
    end if;
  elsif cardinality(serials) > 0 then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;

  for lot in
    select * from public.stock_lots as candidate
    where candidate.product_id = item.id
      and case from_bucket when 'available' then candidate.quantity_available else candidate.quantity_damaged end > 0
      and (not item.serialized or upper(candidate.serial_number) = any (wanted))
    order by candidate.received_at, candidate.sequence
    for update
  loop
    exit when remaining = 0;
    portion := least(remaining,
      case from_bucket when 'available' then lot.quantity_available else lot.quantity_damaged end);
    update public.stock_lots set
      quantity_available = quantity_available
        - case when from_bucket = 'available' then portion else 0 end
        + case when to_bucket = 'available' then portion else 0 end,
      quantity_damaged = quantity_damaged
        - case when from_bucket = 'damaged' then portion else 0 end
        + case when to_bucket = 'damaged' then portion else 0 end
    where id = lot.id;
    insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity,
      unit_cost, reason, note, count_id, document_type, document_id, actor_id)
    values (operation, item.id, lot.id, movement_kind, from_bucket, -portion, lot.unit_cost,
      movement_reason, movement_note, counted_in, source_type, source_id, auth.uid());
    if to_bucket is not null then
      insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity,
        unit_cost, reason, note, count_id, document_type, document_id, actor_id)
      values (operation, item.id, lot.id, movement_kind, to_bucket, portion, lot.unit_cost,
        movement_reason, movement_note, counted_in, source_type, source_id, auth.uid());
    end if;
    lot_id := lot.id;
    quantity := portion;
    unit_cost := lot.unit_cost;
    return next;
    remaining := remaining - portion;
  end loop;
  if remaining > 0 then
    raise exception 'ASH:insufficient_stock' using errcode = 'P0001';
  end if;
end;
$$;

create function ash_private.clean_note(note text)
returns text language plpgsql immutable set search_path = ''
as $$
begin
  if length(btrim(note)) > 500 then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  return nullif(btrim(note), '');
end;
$$;

-- Opening stock: no supplier, no payable and no expense. Cost is per entered unit.
create function ash_private.record_opening_stock(target_product uuid, target_unit smallint,
  amount numeric, cost numeric, expires date, serials text[], key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  item public.products;
begin
  perform ash_private.require_permission('inventory.manage');
  select * into operation, replay from ash_private.begin_operation('opening', key,
    jsonb_build_object('product', target_product, 'unit', target_unit, 'quantity', amount,
      'cost', cost, 'expires', expires, 'serials', serials));
  if replay then return operation; end if;
  item := ash_private.lock_product(target_product);
  perform ash_private.receive_stock(operation, item, ash_private.base_quantity(item, target_unit, amount),
    ash_private.base_cost(item, target_unit, cost), 'opening', 'opening', serials, expires, null, null, null);
  return operation;
end;
$$;

-- Imports opening stock rows in one transaction; any bad row rejects the file.
-- Each row: {row, product_id | product (save_product payload), unit_id, quantity, unit_cost, expires_on}.
create function ash_private.import_opening_stock(rows jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  entry jsonb;
  item public.products;
  target uuid;
begin
  perform ash_private.require_permission('inventory.manage');
  if jsonb_typeof(rows) <> 'array' or jsonb_array_length(rows) = 0 or jsonb_array_length(rows) > 2000 then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('opening_import', key, rows);
  if replay then return operation; end if;
  for entry in select * from jsonb_array_elements(rows) loop
    begin
      target := nullif(entry ->> 'product_id', '')::uuid;
      if target is null then
        target := ash_private.save_product(entry -> 'product');
      end if;
      item := ash_private.lock_product(target);
      perform ash_private.receive_stock(operation, item,
        ash_private.base_quantity(item, (entry ->> 'unit_id')::smallint, (entry ->> 'quantity')::numeric),
        ash_private.base_cost(item, (entry ->> 'unit_id')::smallint, (entry ->> 'unit_cost')::numeric),
        'opening', 'opening', null, nullif(entry ->> 'expires_on', '')::date, null, null, null);
    exception when others then
      raise exception '%', sqlerrm using errcode = sqlstate,
        detail = 'row ' || coalesce(entry ->> 'row', '?');
    end;
  end loop;
  return operation;
end;
$$;

create function ash_private.adjust_stock(target_product uuid, target_unit smallint, direction text,
  amount numeric, adjustment_reason text, note text, cost numeric, serials text[], key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  item public.products;
  quantity_base numeric;
begin
  perform ash_private.require_permission('inventory.adjust');
  if direction not in ('in', 'out')
    or adjustment_reason not in ('found', 'lost', 'correction', 'internal_use', 'other')
    or (direction = 'in' and adjustment_reason in ('lost', 'internal_use'))
    or (direction = 'out' and adjustment_reason = 'found')
    or (adjustment_reason = 'other' and ash_private.clean_note(note) is null) then
    raise exception 'ASH:invalid_reason' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('adjustment', key,
    jsonb_build_object('product', target_product, 'unit', target_unit, 'direction', direction,
      'quantity', amount, 'reason', adjustment_reason, 'note', note, 'cost', cost, 'serials', serials));
  if replay then return operation; end if;
  item := ash_private.lock_product(target_product);
  quantity_base := ash_private.base_quantity(item, target_unit, amount);
  if direction = 'in' then
    perform ash_private.receive_stock(operation, item, quantity_base,
      coalesce(ash_private.base_cost(item, target_unit, cost), ash_private.latest_cost(item.id)),
      'adjustment', 'adjustment', serials, null, adjustment_reason, ash_private.clean_note(note), null);
  else
    perform ash_private.take_stock(operation, item, quantity_base, 'adjustment', 'available', null,
      serials, adjustment_reason, ash_private.clean_note(note), null);
  end if;
  return operation;
end;
$$;

-- Damaged stock stays on its lot but is no longer available for sale.
create function ash_private.mark_damaged(target_product uuid, target_unit smallint, amount numeric,
  note text, serials text[], key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  item public.products;
begin
  perform ash_private.require_permission('inventory.adjust');
  if ash_private.clean_note(note) is null then raise exception 'ASH:note_required' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('damage', key,
    jsonb_build_object('product', target_product, 'unit', target_unit, 'quantity', amount,
      'note', note, 'serials', serials));
  if replay then return operation; end if;
  item := ash_private.lock_product(target_product);
  perform ash_private.take_stock(operation, item, ash_private.base_quantity(item, target_unit, amount),
    'damage', 'available', 'damaged', serials, null, ash_private.clean_note(note), null);
  return operation;
end;
$$;

-- ASH decides each damaged item case by case: write it off, or return it to
-- available stock. Supplier returns of damaged stock arrive with Phase 4.
create function ash_private.resolve_damaged(target_product uuid, target_unit smallint, amount numeric,
  resolution text, note text, serials text[], key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  item public.products;
begin
  perform ash_private.require_permission('inventory.manage');
  if resolution not in ('write_off', 'restore') then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if ash_private.clean_note(note) is null then raise exception 'ASH:note_required' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('damage_' || resolution, key,
    jsonb_build_object('product', target_product, 'unit', target_unit, 'quantity', amount,
      'note', note, 'serials', serials));
  if replay then return operation; end if;
  item := ash_private.lock_product(target_product);
  perform ash_private.take_stock(operation, item, ash_private.base_quantity(item, target_unit, amount),
    case resolution when 'write_off' then 'write_off' else 'damage_restore' end, 'damaged',
    case resolution when 'restore' then 'available' end, serials, null, ash_private.clean_note(note), null);
  return operation;
exception when others then
  if sqlerrm = 'ASH:insufficient_stock' then
    raise exception 'ASH:insufficient_damaged' using errcode = 'P0001';
  end if;
  raise;
end;
$$;

create function ash_private.available_quantity(target_product uuid)
returns numeric language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(quantity_available), 0) from public.stock_lots where product_id = target_product;
$$;

-- Full counts include every active product; partial counts list products.
create function ash_private.start_inventory_count(count_scope text, products uuid[], note text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare created uuid;
begin
  perform ash_private.require_permission('inventory.adjust');
  if count_scope not in ('full', 'partial')
    or (count_scope = 'partial' and coalesce(cardinality(products), 0) = 0) then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  insert into public.inventory_counts (scope, note, started_by)
  values (count_scope, ash_private.clean_note(note), auth.uid()) returning id into created;
  insert into public.inventory_count_lines (count_id, product_id, start_quantity)
    select created, item.id, ash_private.available_quantity(item.id)
    from public.products as item
    where case when count_scope = 'full' then item.active else item.id = any (products) end;
  if not found then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  return created;
exception when unique_violation then
  raise exception 'ASH:count_overlap' using errcode = '23505';
end;
$$;

create function ash_private.record_count(target_count uuid, target_product uuid, target_unit smallint, amount numeric)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  item public.products;
  quantity_base numeric;
begin
  perform ash_private.require_permission('inventory.adjust');
  item := ash_private.lock_product(target_product);
  if amount = 0 then
    quantity_base := 0;
  else
    quantity_base := ash_private.base_quantity(item, target_unit, amount);
  end if;
  update public.inventory_count_lines set
    counted_quantity = quantity_base,
    expected_quantity = ash_private.available_quantity(item.id),
    counted_at = now(),
    counted_by = auth.uid()
  where count_id = target_count and product_id = item.id and open;
  if not found then raise exception 'ASH:count_closed' using errcode = 'P0001'; end if;
end;
$$;

-- Only the administrator approves count differences. Each difference is
-- applied to current stock: shortages leave oldest lots first, surpluses
-- enter as a new lot at the latest known cost.
create function ash_private.approve_inventory_count(target_count uuid, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  line public.inventory_count_lines;
  item public.products;
  difference numeric;
begin
  if not ash_private.is_admin() then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  select * into operation, replay from ash_private.begin_operation('count', key,
    jsonb_build_object('count', target_count));
  if replay then return operation; end if;
  perform 1 from public.inventory_counts where id = target_count and status = 'open' for update;
  if not found then raise exception 'ASH:count_closed' using errcode = 'P0001'; end if;
  for line in select * from public.inventory_count_lines where count_id = target_count order by product_id loop
    if line.counted_quantity is null then
      update public.inventory_count_lines set open = false
        where count_id = line.count_id and product_id = line.product_id;
      continue;
    end if;
    item := ash_private.lock_product(line.product_id);
    difference := line.counted_quantity - line.expected_quantity;
    if difference <> 0 and item.serialized then
      raise exception 'ASH:serialized_count_difference' using errcode = 'P0001';
    end if;
    if difference < 0 then
      perform ash_private.take_stock(operation, item, -difference, 'count', 'available', null,
        null, null, null, target_count);
    elsif difference > 0 then
      perform ash_private.receive_stock(operation, item, difference, ash_private.latest_cost(item.id),
        'count', 'count', null, null, null, null, target_count);
    end if;
    update public.inventory_count_lines set open = false, applied_difference = difference
      where count_id = line.count_id and product_id = line.product_id;
  end loop;
  update public.inventory_counts set status = 'approved', closed_by = auth.uid(), closed_at = now()
    where id = target_count;
  return operation;
exception when others then
  if sqlerrm = 'ASH:insufficient_stock' then
    raise exception 'ASH:count_needs_recount' using errcode = 'P0001';
  end if;
  raise;
end;
$$;

create function ash_private.cancel_inventory_count(target_count uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform ash_private.require_permission('inventory.adjust');
  update public.inventory_counts set status = 'cancelled', closed_by = auth.uid(), closed_at = now()
    where id = target_count and status = 'open'
      and (started_by = auth.uid() or ash_private.is_admin());
  if not found then raise exception 'ASH:count_closed' using errcode = 'P0001'; end if;
  update public.inventory_count_lines set open = false where count_id = target_count;
end;
$$;

-- Quantities for every employee; value and cost only with finance.read_costs.
create function ash_private.stock_levels()
returns table (product_id uuid, available numeric, damaged numeric, stock_value numeric, last_unit_cost numeric)
language plpgsql stable security definer set search_path = ''
as $$
declare costs boolean := ash_private.has_permission('finance.read_costs');
begin
  if not ash_private.is_active() then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  return query
    select item.id,
      coalesce(sum(lot.quantity_available), 0)::numeric,
      coalesce(sum(lot.quantity_damaged), 0)::numeric,
      case when costs then round(coalesce(sum(lot.quantity_available * lot.unit_cost), 0), 2) end,
      case when costs then ash_private.latest_cost(item.id) end
    from public.products as item
    left join public.stock_lots as lot on lot.product_id = item.id
    group by item.id;
end;
$$;

create function ash_private.product_movements(target_product uuid, max_rows integer)
returns table (id bigint, occurred_at timestamptz, kind text, bucket text, quantity numeric,
  unit_cost numeric, reason text, note text, actor_name text, count_id uuid, serial_number text)
language plpgsql stable security definer set search_path = ''
as $$
declare costs boolean := ash_private.has_permission('finance.read_costs');
begin
  if not (ash_private.has_permission('inventory.adjust') or ash_private.has_permission('inventory.manage')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  return query
    select movement.id, movement.occurred_at, movement.kind, movement.bucket, movement.quantity::numeric,
      case when costs then movement.unit_cost::numeric end, movement.reason, movement.note,
      actor.display_name, movement.count_id, lot.serial_number
    from public.inventory_movements as movement
    join public.stock_lots as lot on lot.id = movement.lot_id
    left join public.employees as actor on actor.id = movement.actor_id
    where movement.product_id = target_product
    order by movement.id desc
    limit least(greatest(coalesce(max_rows, 100), 1), 500);
end;
$$;

create function ash_private.product_lots(target_product uuid)
returns table (id uuid, received_at timestamptz, source text, unit_cost numeric, quantity_received numeric,
  quantity_available numeric, quantity_damaged numeric, serial_number text, expires_on date)
language plpgsql stable security definer set search_path = ''
as $$
declare costs boolean := ash_private.has_permission('finance.read_costs');
begin
  if not (ash_private.has_permission('inventory.adjust') or ash_private.has_permission('inventory.manage')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  return query
    select lot.id, lot.received_at, lot.source, case when costs then lot.unit_cost::numeric end,
      lot.quantity_received::numeric, lot.quantity_available::numeric, lot.quantity_damaged::numeric,
      lot.serial_number, lot.expires_on
    from public.stock_lots as lot
    where lot.product_id = target_product and (lot.quantity_available > 0 or lot.quantity_damaged > 0)
    order by lot.received_at, lot.sequence;
end;
$$;

alter table public.stock_operations enable row level security;
alter table public.stock_lots enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.inventory_counts enable row level security;
alter table public.inventory_count_lines enable row level security;

-- Raw lots and movements carry costs, so only cost readers see them directly.
create policy stock_operation_read on public.stock_operations for select to authenticated
  using ((select ash_private.has_permission('finance.read_costs')));
create policy stock_lot_read on public.stock_lots for select to authenticated
  using ((select ash_private.has_permission('finance.read_costs')));
create policy movement_read on public.inventory_movements for select to authenticated
  using ((select ash_private.has_permission('finance.read_costs')));
create policy count_read on public.inventory_counts for select to authenticated
  using ((select ash_private.has_permission('inventory.adjust')) or (select ash_private.is_admin()));
create policy count_line_read on public.inventory_count_lines for select to authenticated
  using ((select ash_private.has_permission('inventory.adjust')) or (select ash_private.is_admin()));

revoke all on public.stock_operations, public.stock_lots, public.inventory_movements,
  public.inventory_counts, public.inventory_count_lines from public, anon, authenticated;
grant select on public.stock_operations, public.stock_lots, public.inventory_movements,
  public.inventory_counts, public.inventory_count_lines to authenticated;

create function public.record_opening_stock(target_product uuid, target_unit smallint, amount numeric,
  cost numeric, expires date, serials text[], key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.record_opening_stock(target_product, target_unit, amount, cost, expires, serials, key); $$;
create function public.import_opening_stock(rows jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.import_opening_stock(rows, key); $$;
create function public.adjust_stock(target_product uuid, target_unit smallint, direction text, amount numeric,
  adjustment_reason text, note text, cost numeric, serials text[], key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.adjust_stock(target_product, target_unit, direction, amount, adjustment_reason, note, cost, serials, key); $$;
create function public.mark_damaged(target_product uuid, target_unit smallint, amount numeric, note text,
  serials text[], key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.mark_damaged(target_product, target_unit, amount, note, serials, key); $$;
create function public.resolve_damaged(target_product uuid, target_unit smallint, amount numeric,
  resolution text, note text, serials text[], key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.resolve_damaged(target_product, target_unit, amount, resolution, note, serials, key); $$;
create function public.start_inventory_count(count_scope text, products uuid[], note text)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.start_inventory_count(count_scope, products, note); $$;
create function public.record_count(target_count uuid, target_product uuid, target_unit smallint, amount numeric)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.record_count(target_count, target_product, target_unit, amount); $$;
create function public.approve_inventory_count(target_count uuid, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.approve_inventory_count(target_count, key); $$;
create function public.cancel_inventory_count(target_count uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.cancel_inventory_count(target_count); $$;
create function public.stock_levels()
returns table (product_id uuid, available numeric, damaged numeric, stock_value numeric, last_unit_cost numeric)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.stock_levels(); $$;
create function public.product_movements(target_product uuid, max_rows integer)
returns table (id bigint, occurred_at timestamptz, kind text, bucket text, quantity numeric,
  unit_cost numeric, reason text, note text, actor_name text, count_id uuid, serial_number text)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.product_movements(target_product, max_rows); $$;
create function public.product_lots(target_product uuid)
returns table (id uuid, received_at timestamptz, source text, unit_cost numeric, quantity_received numeric,
  quantity_available numeric, quantity_damaged numeric, serial_number text, expires_on date)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.product_lots(target_product); $$;

revoke execute on function ash_private.begin_operation(text, uuid, jsonb), ash_private.lock_product(uuid),
  ash_private.base_quantity(public.products, smallint, numeric), ash_private.base_cost(public.products, smallint, numeric),
  ash_private.latest_cost(uuid), ash_private.clean_serials(text[]),
  ash_private.receive_stock(uuid, public.products, numeric, numeric, text, text, text[], date, text, text, uuid),
  ash_private.take_stock(uuid, public.products, numeric, text, text, text, text[], text, text, uuid, text, uuid),
  ash_private.clean_note(text), ash_private.available_quantity(uuid),
  ash_private.record_opening_stock(uuid, smallint, numeric, numeric, date, text[], uuid),
  ash_private.import_opening_stock(jsonb, uuid),
  ash_private.adjust_stock(uuid, smallint, text, numeric, text, text, numeric, text[], uuid),
  ash_private.mark_damaged(uuid, smallint, numeric, text, text[], uuid),
  ash_private.resolve_damaged(uuid, smallint, numeric, text, text, text[], uuid),
  ash_private.start_inventory_count(text, uuid[], text), ash_private.record_count(uuid, uuid, smallint, numeric),
  ash_private.approve_inventory_count(uuid, uuid), ash_private.cancel_inventory_count(uuid),
  ash_private.stock_levels(), ash_private.product_movements(uuid, integer), ash_private.product_lots(uuid)
  from public, anon, authenticated;
grant execute on function
  ash_private.record_opening_stock(uuid, smallint, numeric, numeric, date, text[], uuid),
  ash_private.import_opening_stock(jsonb, uuid),
  ash_private.adjust_stock(uuid, smallint, text, numeric, text, text, numeric, text[], uuid),
  ash_private.mark_damaged(uuid, smallint, numeric, text, text[], uuid),
  ash_private.resolve_damaged(uuid, smallint, numeric, text, text, text[], uuid),
  ash_private.start_inventory_count(text, uuid[], text), ash_private.record_count(uuid, uuid, smallint, numeric),
  ash_private.approve_inventory_count(uuid, uuid), ash_private.cancel_inventory_count(uuid),
  ash_private.stock_levels(), ash_private.product_movements(uuid, integer), ash_private.product_lots(uuid)
  to authenticated;

revoke all on function public.record_opening_stock(uuid, smallint, numeric, numeric, date, text[], uuid),
  public.import_opening_stock(jsonb, uuid),
  public.adjust_stock(uuid, smallint, text, numeric, text, text, numeric, text[], uuid),
  public.mark_damaged(uuid, smallint, numeric, text, text[], uuid),
  public.resolve_damaged(uuid, smallint, numeric, text, text, text[], uuid),
  public.start_inventory_count(text, uuid[], text), public.record_count(uuid, uuid, smallint, numeric),
  public.approve_inventory_count(uuid, uuid), public.cancel_inventory_count(uuid),
  public.stock_levels(), public.product_movements(uuid, integer), public.product_lots(uuid)
  from public, anon, authenticated;
grant execute on function public.record_opening_stock(uuid, smallint, numeric, numeric, date, text[], uuid),
  public.import_opening_stock(jsonb, uuid),
  public.adjust_stock(uuid, smallint, text, numeric, text, text, numeric, text[], uuid),
  public.mark_damaged(uuid, smallint, numeric, text, text[], uuid),
  public.resolve_damaged(uuid, smallint, numeric, text, text, text[], uuid),
  public.start_inventory_count(text, uuid[], text), public.record_count(uuid, uuid, smallint, numeric),
  public.approve_inventory_count(uuid, uuid), public.cancel_inventory_count(uuid),
  public.stock_levels(), public.product_movements(uuid, integer), public.product_lots(uuid)
  to authenticated;
