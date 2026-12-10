-- Forgiving search and picking serials from stock.
--
-- 1. Every search folds Arabic letter variants (أ إ آ ٱ -> ا, ى -> ي, ة -> ه,
--    ؤ -> و, ئ -> ي), drops diacritics and tatweel, turns Arabic-Indic digits
--    into Latin ones and ignores case. Each typed word must appear in the text,
--    or be one typo away (two for words of seven letters or more), so partial
--    words and small spelling mistakes still find the item. The browser uses the
--    same rules (src/lib/search.ts) for lists it already holds.
-- 2. search_customers and search_products serve the type-ahead suggestions.
--    They run as the caller, so row security still decides what is visible.
-- 3. pos_find_products uses the same matching and also finds an item by a
--    serial number in stock, returning that serial so the cashier never types it.
-- 4. available_serials lists the serials in stock for one item, oldest first,
--    so the cashier, the repair bill and the parts desk pick instead of typing.

create extension if not exists fuzzystrmatch with schema extensions;

create function ash_private.search_fold(value text)
returns text language sql immutable parallel safe set search_path = ''
as $$
  select btrim(regexp_replace(lower(regexp_replace(
    translate(coalesce(value, ''),
      'أإآٱىةؤئ٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹',
      'اااايهوي01234567890123456789'),
    '[ً-ٰٟـ]', '', 'g')), '\s+', ' ', 'g'));
$$;

-- 0 when some typed word is missing; otherwise higher is a better match
-- (3 = a word starts with it, 2 = contained, 1 = within the typo allowance).
create function ash_private.search_score(term text, target text)
returns real language plpgsql immutable parallel safe set search_path = ''
as $$
declare
  hay text := ash_private.search_fold(target);
  words text[];
  word text;
  candidate text;
  allowed int;
  best real;
  total real := 0;
  counted int := 0;
begin
  words := array(select piece from regexp_split_to_table(hay, '[\s\-_/.,()،+]+') as piece where piece <> '');
  for word in select piece from regexp_split_to_table(ash_private.search_fold(term), '\s+') as piece
      where piece <> '' loop
    counted := counted + 1;
    best := 0;
    if position(word in hay) > 0 then
      best := 2;
      foreach candidate in array words loop
        if starts_with(candidate, word) then best := 3; exit; end if;
      end loop;
    elsif length(word) >= 4 and word ~ '[^0-9]' then
      allowed := case when length(word) >= 7 then 2 else 1 end;
      foreach candidate in array words loop
        if least(extensions.levenshtein(word, candidate),
            extensions.levenshtein(word, left(candidate, length(word)))) <= allowed then
          best := 1;
          exit;
        end if;
      end loop;
    end if;
    if best = 0 then return 0; end if;
    total := total + best;
  end loop;
  if counted = 0 then return 0; end if;
  return total / counted;
end;
$$;

grant execute on function ash_private.search_fold(text), ash_private.search_score(text, text) to authenticated;

create function public.search_customers(term text, max_rows integer default 8)
returns table (id uuid, name text, phone text)
language plpgsql stable security invoker set search_path = ''
as $$
declare
  clean text := left(nullif(btrim(regexp_replace(term, '\s+', ' ', 'g')), ''), 60);
  digits text := regexp_replace(translate(coalesce(clean, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'),
    '[\s\-]', '', 'g');
begin
  if clean is null then return; end if;
  max_rows := least(greatest(coalesce(max_rows, 8), 1), 50);
  if digits ~ '^\+?[0-9]{3,15}$' then
    return query select customer.id, customer.name, customer.phone from public.customers as customer
      where customer.phone like '%' || ltrim(digits, '+') || '%'
      order by customer.created_at desc limit max_rows;
  else
    return query select customer.id, customer.name, customer.phone
      from public.customers as customer
      cross join lateral (select ash_private.search_score(clean, customer.name) as score) as match
      where match.score > 0
      order by match.score desc, length(customer.name), customer.name limit max_rows;
  end if;
end;
$$;

create function public.search_products(term text, max_rows integer default 10)
returns table (id uuid, name text, variant_label text, sku text, serialized boolean)
language plpgsql stable security invoker set search_path = ''
as $$
declare
  clean text := left(nullif(btrim(regexp_replace(term, '\s+', ' ', 'g')), ''), 80);
begin
  if clean is null then return; end if;
  max_rows := least(greatest(coalesce(max_rows, 10), 1), 50);
  return query
    with hits as (
      select item.id, 10::real as score from public.products as item
        join public.barcodes as code on code.product_id = item.id and code.active and code.value = clean
        where item.active
      union all
      select item.id, ash_private.search_score(clean,
          concat_ws(' ', item.name, item.variant_label, item.sku, item.brand))
        from public.products as item where item.active
    ), best as (
      select hits.id, max(hits.score) as score from hits group by hits.id having max(hits.score) > 0
    )
    select item.id, item.name, item.variant_label, item.sku, item.serialized
      from best join public.products as item on item.id = best.id
      order by best.score desc, item.name limit max_rows;
end;
$$;

revoke all on function public.search_customers(text, integer), public.search_products(text, integer)
  from public, anon, authenticated;
grant execute on function public.search_customers(text, integer), public.search_products(text, integer)
  to authenticated;

-- Serials in stock ----------------------------------------------------------------

create function ash_private.available_serials(target_product uuid)
returns text[] language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (ash_private.has_permission('sales.checkout') or ash_private.has_permission('sales.correct_own_shift')
      or ash_private.has_permission('sales.correct_history') or ash_private.has_permission('inventory.issue_parts')
      or ash_private.has_permission('inventory.adjust')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  return coalesce(array(
    select lot.serial_number from public.stock_lots as lot
      where lot.product_id = target_product and lot.serial_number is not null and lot.quantity_available > 0
      order by lot.received_at, lot.sequence
      limit 500), '{}');
end;
$$;

create function public.available_serials(target_product uuid)
returns text[] language sql stable security invoker set search_path = ''
as $$ select ash_private.available_serials(target_product); $$;

revoke all on function ash_private.available_serials(uuid), public.available_serials(uuid)
  from public, anon, authenticated;
grant execute on function ash_private.available_serials(uuid), public.available_serials(uuid) to authenticated;

-- The cashier's lookup ------------------------------------------------------------

create or replace function ash_private.pos_find_products(search text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  term text := ash_private.clean_text(search);
  result jsonb;
begin
  if not (ash_private.has_permission('sales.checkout') or ash_private.has_permission('sales.correct_own_shift')
      or ash_private.has_permission('sales.correct_history')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if term is null or length(term) > 80 then return '[]'::jsonb; end if;
  with exact as (
    select code.product_id, code.unit_id from public.barcodes as code where code.active and code.value = term
  ), serial as (
    select lot.product_id, lot.serial_number from public.stock_lots as lot
      where lot.serial_number is not null and lot.quantity_available > 0 and upper(lot.serial_number) = upper(term)
  ), hits as (
    select item.id, exact.unit_id as scanned_unit, null::text as scanned_serial, 0 as rank, 10::real as score
      from public.products as item join exact on exact.product_id = item.id where item.active
    union all
    select item.id, null::smallint, serial.serial_number, 0, 10
      from public.products as item join serial on serial.product_id = item.id where item.active
    union all
    select item.id, null::smallint, null, 1, 10 from public.products as item
      where item.active and upper(item.sku) = upper(term)
    union all
    select scored.id, null::smallint, null, 2, scored.score from (
      select item.id, ash_private.search_score(term,
          concat_ws(' ', item.name, item.variant_label, item.sku, item.brand)) as score
        from public.products as item
        where item.active and not exists (select from exact) and not exists (select from serial)
    ) as scored where scored.score > 0
  ), picked as (
    select distinct on (hits.id) hits.id, hits.scanned_unit, hits.scanned_serial, hits.rank, hits.score
      from hits order by hits.id, hits.rank, hits.score desc
  ), ranked as (
    select picked.*, item.name from picked join public.products as item on item.id = picked.id
    order by picked.rank, picked.score desc, item.name limit 20
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', item.id,
      'name', item.name || coalesce(' ' || item.variant_label, ''),
      'sku', item.sku,
      'serialized', item.serialized,
      'base_unit_id', item.base_unit_id,
      'min_price', item.min_price,
      'exact', ranked.rank < 2,
      'scanned_unit_id', ranked.scanned_unit,
      'scanned_serial', ranked.scanned_serial,
      'available', ash_private.available_quantity(item.id),
      'units', (select jsonb_agg(jsonb_build_object('unit_id', pu.unit_id, 'name', unit.name, 'factor', pu.factor,
          'fractional', unit.fractional) order by pu.factor)
        from public.product_units as pu join public.units as unit on unit.id = pu.unit_id where pu.product_id = item.id),
      'prices', (select coalesce(jsonb_object_agg(price.price_list_id::text, price.price), '{}'::jsonb)
        from public.product_prices as price where price.product_id = item.id)
    ) order by ranked.rank, ranked.score desc, ranked.name), '[]'::jsonb)
  into result
  from ranked join public.products as item on item.id = ranked.id;
  return result;
end;
$$;
