-- Forgiving search and serial picking. Run after all migrations; every
-- fixture is rolled back.
begin;

insert into auth.users (id, email)
select 'e0000000-0000-4000-8000-000000000a01', 'admin@search-test.invalid'
where not exists (select from public.employees where role = 'admin');
update auth.users set raw_app_meta_data =
  '{"ash_employee":{"display_name":"Test administrator","role":"admin"}}'
where id = 'e0000000-0000-4000-8000-000000000a01';
set constraints auth.ash_provision_employee immediate;
select set_config('ash_test.admin_id', (select id::text from public.employees where role = 'admin'), true);
insert into auth.users (id, email, raw_app_meta_data) values
  ('e0000000-0000-4000-8000-000000000a02', 'cashier@search-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Search cashier',
      'role', 'cashier', 'actor_id', current_setting('ash_test.admin_id')))),
  ('e0000000-0000-4000-8000-000000000a03', 'tech@search-test.invalid',
    jsonb_build_object('ash_employee', jsonb_build_object('display_name', 'Search technician',
      'role', 'technician', 'actor_id', current_setting('ash_test.admin_id'))));

create temporary table fixture (name text primary key, id uuid) on commit drop;
grant all on fixture to authenticated;
create function pg_temp.as_employee(target text) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', target, true); $$;
create function pg_temp.id_of(target text) returns uuid language sql as
  $$ select id from fixture where name = target $$;
create function pg_temp.expect_error(statement text, code text)
returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'Expected % but the statement succeeded: %', code, statement;
exception when others then
  if sqlerrm <> code then raise; end if;
end;
$$;

-- Folding and matching rules (mirrored by src/lib/search.ts).
do $$
begin
  if ash_private.search_fold('أحمد مُحمّد الكبيرة ١٢٣ إبراهيم') <> 'احمد محمد الكبيره 123 ابراهيم' then
    raise exception 'Folding is wrong: %', ash_private.search_fold('أحمد مُحمّد الكبيرة ١٢٣ إبراهيم');
  end if;
  if ash_private.search_score('كمبرسور', 'كمبروسر تكييف شارب') = 0 then raise exception 'One typo was not forgiven'; end if;
  if ash_private.search_score('شار حصان', 'كمبروسر شارب 1.5 حصان') = 0 then raise exception 'Partial words in any order failed'; end if;
  if ash_private.search_score('مروه', 'مروة') = 0 or ash_private.search_score('احمد', 'أحمد') = 0 then
    raise exception 'Letter variants are not folded';
  end if;
  if ash_private.search_score('فلتر ميه', 'فلتر مياه تجربة') = 0 then raise exception 'Short word missing a letter failed'; end if;
  if ash_private.search_score('ثلاجه', 'كمبروسر شارب') > 0 then raise exception 'Unrelated word matched'; end if;
  if ash_private.search_score('01012', 'ahmed 01099') > 0 then raise exception 'Numbers must not match with typos'; end if;
end;
$$;

set local role authenticated;

select pg_temp.as_employee(current_setting('ash_test.admin_id'));
do $$
declare
  piece smallint := (select id from public.units where code = 'piece');
  retail smallint := (select id from public.price_lists where code = 'retail');
begin
  insert into fixture (name, id) values
    ('compressor', public.save_product(jsonb_build_object('name', 'كمبروسر شارب سرشتست', 'base_unit_id', piece,
      'serialized', true, 'prices', jsonb_build_object(retail::text, 5000)))),
    ('filter', public.save_product(jsonb_build_object('name', 'فلتر مياه سرشتست', 'base_unit_id', piece,
      'prices', jsonb_build_object(retail::text, 50))));
  perform public.record_opening_stock(pg_temp.id_of('compressor'), piece, 3, 4000, null,
    array['SRCH-A1', 'SRCH-A2', 'SRCH-A3'], gen_random_uuid());
  perform public.record_opening_stock(pg_temp.id_of('filter'), piece, 5, 20, null, null, gen_random_uuid());
end;
$$;

do $$
declare
  found jsonb;
  names text[];
begin
  perform pg_temp.as_employee('e0000000-0000-4000-8000-000000000a02');
  perform public.save_customer(jsonb_build_object('name', 'مروة إبراهيم سرشتست', 'phone', '01098765432'));
  -- Typo and missing hamza still find the customer; phone digits too.
  select array_agg(name) into names from public.search_customers('مروه ابراهم سرشتست');
  if not ('مروة إبراهيم سرشتست' = any(coalesce(names, '{}'))) then raise exception 'Customer fuzzy search failed: %', names; end if;
  select array_agg(name) into names from public.search_customers('٠١٠٩٨٧٦');
  if not ('مروة إبراهيم سرشتست' = any(coalesce(names, '{}'))) then raise exception 'Customer phone search failed'; end if;
  -- Product suggestions forgive a typo.
  select array_agg(name) into names from public.search_products('كمبرسور سرشتست');
  if not ('كمبروسر شارب سرشتست' = any(coalesce(names, '{}'))) then raise exception 'Product fuzzy search failed: %', names; end if;
  -- The cashier's lookup forgives typos too.
  found := public.pos_find_products('فلطر سرشتست');
  if not exists (select from jsonb_array_elements(found) as item where (item ->> 'id')::uuid = pg_temp.id_of('filter')) then
    raise exception 'POS fuzzy lookup failed: %', found;
  end if;
  -- Scanning a serial in stock finds the item and returns the serial.
  found := public.pos_find_products('srch-a2');
  if jsonb_array_length(found) <> 1 or found -> 0 ->> 'scanned_serial' <> 'SRCH-A2'
      or (found -> 0 ->> 'exact')::boolean is not true then
    raise exception 'Serial scan failed: %', found;
  end if;
  -- Serials in stock, oldest first.
  if public.available_serials(pg_temp.id_of('compressor')) <> array['SRCH-A1', 'SRCH-A2', 'SRCH-A3'] then
    raise exception 'Available serials wrong: %', public.available_serials(pg_temp.id_of('compressor'));
  end if;
  -- A sold serial leaves the list.
  perform public.open_shift(0, gen_random_uuid());
  perform public.checkout_sale(jsonb_build_object(
    'price_list_id', (select id from public.price_lists where code = 'retail'),
    'lines', jsonb_build_array(jsonb_build_object('product_id', pg_temp.id_of('compressor'), 'quantity', 1,
      'serials', jsonb_build_array('SRCH-A1'))),
    'payments', jsonb_build_array(jsonb_build_object('method', 'cash', 'amount', '5000'))), gen_random_uuid());
  if public.available_serials(pg_temp.id_of('compressor')) <> array['SRCH-A2', 'SRCH-A3'] then
    raise exception 'Sold serial still listed: %', public.available_serials(pg_temp.id_of('compressor'));
  end if;
  if jsonb_array_length(public.pos_find_products('SRCH-A1')) <> 0 then
    raise exception 'A sold serial was still found by scan';
  end if;
  -- A technician without sales or parts-desk access cannot list serials.
  perform pg_temp.as_employee('e0000000-0000-4000-8000-000000000a03');
  perform pg_temp.expect_error(format('select public.available_serials(%L)', pg_temp.id_of('compressor')), 'ASH:forbidden');
end;
$$;

rollback;
