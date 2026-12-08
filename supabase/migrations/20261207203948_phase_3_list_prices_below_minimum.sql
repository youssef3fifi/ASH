-- ASH reported on 7 December 2026 that saving an item failed whenever a list
-- price (for example the technician or wholesale price) was below the item's
-- minimum price. That check was not an approved rule, so it is removed. The
-- minimum price applies to the final selling price at checkout (Phase 5).

create or replace function ash_private.save_product(payload jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  saved_id uuid := nullif(payload ->> 'id', '')::uuid;
  existing public.products;
  new_sku text := upper(ash_private.clean_text(payload ->> 'sku'));
  new_base smallint := (payload ->> 'base_unit_id')::smallint;
  new_serialized boolean := coalesce((payload ->> 'serialized')::boolean, false);
  new_min numeric(12, 2) := nullif(payload ->> 'min_price', '')::numeric;
  entry jsonb;
  list_key text;
  new_price numeric(12, 2);
  old_price numeric(12, 2);
  unit_factor numeric(12, 4);
  has_history boolean := false;
begin
  perform ash_private.require_permission('inventory.manage');
  if jsonb_typeof(payload) <> 'object' or new_base is null
    or not exists (select from public.units where id = new_base)
    or ash_private.clean_text(payload ->> 'name') is null then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  if new_serialized and (select fractional from public.units where id = new_base) then
    raise exception 'ASH:serialized_fractional_unit' using errcode = 'P0001';
  end if;

  if saved_id is not null then
    select * into existing from public.products where id = saved_id for update;
    if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
    has_history := exists (select from public.inventory_movements as movement where movement.product_id = existing.id);
    if has_history and (existing.base_unit_id <> new_base or existing.serialized <> new_serialized) then
      raise exception 'ASH:locked_by_stock' using errcode = 'P0001';
    end if;
    update public.products set
      sku = coalesce(new_sku, existing.sku),
      name = ash_private.clean_text(payload ->> 'name'),
      category_id = nullif(payload ->> 'category_id', '')::uuid,
      brand = ash_private.clean_text(payload ->> 'brand'),
      manufacturer = ash_private.clean_text(payload ->> 'manufacturer'),
      base_unit_id = new_base,
      serialized = new_serialized,
      tracks_expiry = coalesce((payload ->> 'tracks_expiry')::boolean, false),
      min_price = new_min,
      low_stock_threshold = nullif(payload ->> 'low_stock_threshold', '')::numeric,
      warranty_days = nullif(payload ->> 'warranty_days', '')::integer,
      active = coalesce((payload ->> 'active')::boolean, existing.active),
      updated_at = now(),
      updated_by = auth.uid()
    where id = existing.id;
    if existing.base_unit_id <> new_base then
      delete from public.product_units where product_units.product_id = existing.id
        and unit_id = new_base;
      update public.product_units set unit_id = new_base
        where product_units.product_id = existing.id and unit_id = existing.base_unit_id;
    end if;
    if existing.min_price is distinct from new_min then
      insert into public.product_price_history (product_id, price_list_id, previous_price, new_price, changed_by)
      values (existing.id, null, existing.min_price, new_min, auth.uid());
    end if;
  else
    insert into public.products (sku, name, category_id, brand, manufacturer, base_unit_id,
      serialized, tracks_expiry, min_price, low_stock_threshold, warranty_days, updated_by)
    values (
      coalesce(new_sku, 'ASH-' || lpad(nextval('public.product_sku_seq')::text, 5, '0')),
      ash_private.clean_text(payload ->> 'name'),
      nullif(payload ->> 'category_id', '')::uuid,
      ash_private.clean_text(payload ->> 'brand'),
      ash_private.clean_text(payload ->> 'manufacturer'),
      new_base, new_serialized,
      coalesce((payload ->> 'tracks_expiry')::boolean, false),
      new_min,
      nullif(payload ->> 'low_stock_threshold', '')::numeric,
      nullif(payload ->> 'warranty_days', '')::integer,
      auth.uid())
    returning id into saved_id;
    insert into public.product_units (product_id, unit_id, factor) values (saved_id, new_base, 1);
    if new_min is not null then
      insert into public.product_price_history (product_id, price_list_id, previous_price, new_price, changed_by)
      values (saved_id, null, null, new_min, auth.uid());
    end if;
  end if;

  if payload ? 'units' then
    if jsonb_typeof(payload -> 'units') <> 'array' then
      raise exception 'ASH:invalid' using errcode = 'P0001';
    end if;
    -- Units with active barcodes or stock history stay; others are replaced.
    delete from public.product_units as unit
      where unit.product_id = saved_id and unit.unit_id <> new_base
        and not exists (select from public.barcodes where barcodes.product_id = unit.product_id and barcodes.unit_id = unit.unit_id)
        and not exists (select from jsonb_array_elements(payload -> 'units') as wanted
          where (wanted ->> 'unit_id')::smallint = unit.unit_id);
    for entry in select * from jsonb_array_elements(payload -> 'units') loop
      unit_factor := (entry ->> 'factor')::numeric;
      if (entry ->> 'unit_id')::smallint = new_base then continue; end if;
      if unit_factor is null or unit_factor <= 0
        or not exists (select from public.units where id = (entry ->> 'unit_id')::smallint)
        or (new_serialized and unit_factor <> trunc(unit_factor)) then
        raise exception 'ASH:invalid_unit' using errcode = 'P0001';
      end if;
      insert into public.product_units (product_id, unit_id, factor)
      values (saved_id, (entry ->> 'unit_id')::smallint, unit_factor)
      on conflict on constraint product_units_pkey do update set factor = excluded.factor;
    end loop;
  end if;

  if payload ? 'prices' then
    if jsonb_typeof(payload -> 'prices') <> 'object' then
      raise exception 'ASH:invalid' using errcode = 'P0001';
    end if;
    for list_key in select jsonb_object_keys(payload -> 'prices') loop
      new_price := nullif(payload -> 'prices' ->> list_key, '')::numeric;
      if not exists (select from public.price_lists where id = list_key::smallint) then
        raise exception 'ASH:invalid' using errcode = 'P0001';
      end if;
      select price into old_price from public.product_prices
        where product_prices.product_id = saved_id and price_list_id = list_key::smallint;
      if old_price is not distinct from new_price then continue; end if;
      if new_price is null then
        delete from public.product_prices
          where product_prices.product_id = saved_id and price_list_id = list_key::smallint;
      else
        insert into public.product_prices (product_id, price_list_id, price, updated_by)
        values (saved_id, list_key::smallint, new_price, auth.uid())
        on conflict on constraint product_prices_pkey do update
          set price = excluded.price, updated_at = now(), updated_by = excluded.updated_by;
      end if;
      insert into public.product_price_history (product_id, price_list_id, previous_price, new_price, changed_by)
      values (saved_id, list_key::smallint, old_price, new_price, auth.uid());
    end loop;
  end if;

  return saved_id;
exception
  when unique_violation then raise exception 'ASH:duplicate_sku' using errcode = '23505';
  when invalid_text_representation or numeric_value_out_of_range or invalid_parameter_value then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  when check_violation then raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;
