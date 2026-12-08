-- Phase 4 purchasing and suppliers: suppliers, optional purchase orders,
-- confirmed purchase invoices (one per delivery), supplier payments,
-- supplier balances and statements, purchase returns with supplier credits
-- and warranty claims, opening supplier balances, corrections and private
-- attachments.
--
-- ASH decisions (8 December 2026): an invoice is fully paid or fully unpaid;
-- an unpaid purchase needs a supplier with at least a name and phone; only
-- the administrator purchases (purchasing.manage); a cash payment comes from
-- the shop drawer or the owner's pocket, chosen per payment.
--
-- Money: Phase 5 builds the full financial foundation. This phase writes the
-- funds movements that purchases cause (payments out, refunds in, owner
-- deposits) so Phase 5 starts from complete history.

-- Movements for supplier replacements and rejected warranty claims, and
-- corrections of untouched purchase lots.
alter table public.inventory_movements drop constraint inventory_movements_kind_check;
alter table public.inventory_movements add constraint inventory_movements_kind_check check (kind in (
  'opening', 'purchase', 'purchase_return', 'purchase_replacement', 'purchase_correction', 'claim_rejected',
  'sale', 'sale_return', 'adjustment', 'damage', 'damage_restore', 'write_off', 'count',
  'custody_issue', 'custody_return'));

create table public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  company text check (length(btrim(company)) between 1 and 120),
  phone text check (phone ~ '^\+?[0-9]{6,15}$'),
  address text check (length(btrim(address)) between 1 and 300),
  notes text check (length(notes) <= 1000),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references public.employees (id),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.employees (id)
);
create index suppliers_name_idx on public.suppliers (lower(name));
create index suppliers_phone_idx on public.suppliers (phone);
create index suppliers_created_by_idx on public.suppliers (created_by);
create index suppliers_updated_by_idx on public.suppliers (updated_by);

create sequence public.purchase_order_seq;
create table public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('PO-' || lpad(nextval('public.purchase_order_seq')::text, 5, '0')),
  operation_id uuid not null references public.stock_operations (id),
  supplier_id uuid not null references public.suppliers (id),
  status text not null default 'open' check (status in ('open', 'received', 'closed', 'cancelled')),
  note text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  created_by uuid references public.employees (id),
  closed_at timestamptz,
  closed_by uuid references public.employees (id),
  check ((status = 'open') = (closed_at is null))
);
create index purchase_orders_supplier_idx on public.purchase_orders (supplier_id, created_at desc);
create index purchase_orders_status_idx on public.purchase_orders (status, created_at desc);
create index purchase_orders_operation_idx on public.purchase_orders (operation_id);
create index purchase_orders_created_by_idx on public.purchase_orders (created_by);
create index purchase_orders_closed_by_idx on public.purchase_orders (closed_by);

-- Quantities in the entered unit and in base units; received counts base units.
create table public.purchase_order_lines (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.purchase_orders (id),
  line_no smallint not null,
  product_id uuid not null references public.products (id),
  unit_id smallint not null references public.units (id),
  quantity numeric(14, 2) not null check (quantity > 0),
  quantity_base numeric(14, 2) not null check (quantity_base > 0),
  expected_price numeric(12, 2) check (expected_price >= 0),
  quantity_received_base numeric(14, 2) not null default 0
    check (quantity_received_base >= 0 and quantity_received_base <= quantity_base),
  unique (order_id, line_no),
  foreign key (product_id, unit_id) references public.product_units (product_id, unit_id)
);
create index purchase_order_lines_product_idx on public.purchase_order_lines (product_id, unit_id);
create index purchase_order_lines_unit_idx on public.purchase_order_lines (unit_id);

create sequence public.purchase_invoice_seq;
-- kind 'opening' is an opening supplier payable: no lines and no stock.
create table public.purchase_invoices (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('PUR-' || lpad(nextval('public.purchase_invoice_seq')::text, 5, '0')),
  kind text not null default 'purchase' check (kind in ('purchase', 'opening')),
  operation_id uuid not null references public.stock_operations (id),
  supplier_id uuid references public.suppliers (id),
  supplier_label text check (length(btrim(supplier_label)) between 1 and 120),
  supplier_invoice_number text check (length(btrim(supplier_invoice_number)) between 1 and 60),
  order_id uuid references public.purchase_orders (id),
  invoice_date date not null,
  items_total numeric(14, 2) not null default 0 check (items_total >= 0),
  discount numeric(14, 2) not null default 0 check (discount >= 0 and discount <= items_total),
  transport_cost numeric(14, 2) not null default 0 check (transport_cost >= 0),
  shipping_cost numeric(14, 2) not null default 0 check (shipping_cost >= 0),
  freight_treatment text not null default 'inventory' check (freight_treatment in ('inventory', 'expense')),
  total numeric(14, 2) not null check (total >= 0),
  status text not null check (status in ('paid', 'unpaid')),
  note text check (length(note) <= 500),
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  created_by uuid references public.employees (id),
  check (status = 'paid' or supplier_id is not null),
  check (total = items_total - discount + transport_cost + shipping_cost)
);
create index purchase_invoices_supplier_idx on public.purchase_invoices (supplier_id, created_at desc);
create index purchase_invoices_order_idx on public.purchase_invoices (order_id);
create index purchase_invoices_status_idx on public.purchase_invoices (status, created_at desc);
create index purchase_invoices_operation_idx on public.purchase_invoices (operation_id);
create index purchase_invoices_created_by_idx on public.purchase_invoices (created_by);

-- supplier_amount: what the supplier charges for the line after its share of
-- the invoice discount. landed_amount adds the freight share when freight is
-- inventory cost. unit_cost is landed_amount per base unit (the lot cost).
create table public.purchase_invoice_lines (
  id bigint generated always as identity primary key,
  invoice_id uuid not null references public.purchase_invoices (id),
  line_no smallint not null,
  product_id uuid not null references public.products (id),
  unit_id smallint not null references public.units (id),
  quantity numeric(14, 2) not null check (quantity > 0),
  quantity_base numeric(14, 2) not null check (quantity_base > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  line_discount numeric(14, 2) not null default 0 check (line_discount >= 0),
  net_amount numeric(14, 2) not null check (net_amount >= 0),
  supplier_amount numeric(14, 4) not null check (supplier_amount >= 0),
  landed_amount numeric(14, 4) not null check (landed_amount >= 0),
  unit_cost numeric(14, 4) not null check (unit_cost >= 0),
  order_line_id bigint references public.purchase_order_lines (id),
  unique (invoice_id, line_no),
  foreign key (product_id, unit_id) references public.product_units (product_id, unit_id)
);
create index purchase_invoice_lines_product_idx on public.purchase_invoice_lines (product_id, unit_id);
create index purchase_invoice_lines_unit_idx on public.purchase_invoice_lines (unit_id);
create index purchase_invoice_lines_order_line_idx on public.purchase_invoice_lines (order_line_id);

alter table public.stock_lots add column purchase_line_id bigint references public.purchase_invoice_lines (id);
create index stock_lots_purchase_line_idx on public.stock_lots (purchase_line_id);

create table public.purchase_invoice_revisions (
  id bigint generated always as identity primary key,
  invoice_id uuid not null references public.purchase_invoices (id),
  revision integer not null,
  operation_id uuid not null references public.stock_operations (id),
  reason text not null check (length(btrim(reason)) between 1 and 500),
  before jsonb not null,
  after jsonb not null,
  changed_by uuid references public.employees (id),
  changed_at timestamptz not null default now(),
  unique (invoice_id, revision)
);
create index purchase_invoice_revisions_operation_idx on public.purchase_invoice_revisions (operation_id);
create index purchase_invoice_revisions_actor_idx on public.purchase_invoice_revisions (changed_by);

create sequence public.supplier_payment_seq;
-- One payment settles the whole invoice: money plus any supplier credit used.
create table public.supplier_payments (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('SP-' || lpad(nextval('public.supplier_payment_seq')::text, 5, '0')),
  operation_id uuid not null references public.stock_operations (id),
  invoice_id uuid not null unique references public.purchase_invoices (id),
  supplier_id uuid references public.suppliers (id),
  amount numeric(14, 2) not null check (amount >= 0),
  credit_used numeric(14, 2) not null default 0 check (credit_used >= 0),
  method text check (method in ('cash', 'bank_transfer', 'instapay', 'wallet')),
  cash_source text check (cash_source in ('drawer', 'owner')),
  reference text check (length(btrim(reference)) between 1 and 80),
  paid_at timestamptz not null default now(),
  paid_by uuid references public.employees (id),
  check ((amount > 0) = (method is not null)),
  check ((method is not distinct from 'cash') = (cash_source is not null)),
  check (amount + credit_used > 0),
  check (credit_used = 0 or supplier_id is not null)
);
create index supplier_payments_supplier_idx on public.supplier_payments (supplier_id, paid_at desc);
create index supplier_payments_operation_idx on public.supplier_payments (operation_id);
create index supplier_payments_paid_by_idx on public.supplier_payments (paid_by);

-- Funds movements caused by purchasing. Phase 5 extends the kinds.
-- Positive amounts add money to the account, negative amounts take it out.
create table public.fund_movements (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  operation_id uuid not null references public.stock_operations (id),
  account text not null check (account in ('cash', 'bank_transfer', 'instapay', 'wallet')),
  kind text not null check (kind in ('supplier_payment', 'supplier_refund', 'owner_deposit')),
  amount numeric(14, 2) not null check (amount <> 0),
  document_type text not null,
  document_id uuid not null,
  actor_id uuid references public.employees (id),
  note text check (length(note) <= 500)
);
create index fund_movements_operation_idx on public.fund_movements (operation_id);
create index fund_movements_document_idx on public.fund_movements (document_type, document_id);
create index fund_movements_account_idx on public.fund_movements (account, occurred_at);
create index fund_movements_actor_idx on public.fund_movements (actor_id);

-- Supplier statement. payable_change: what ASH owes the supplier.
-- credit_change: credit the supplier owes ASH. money: cash paid to (+) or
-- refunded by (-) the supplier, for the statement only.
create table public.supplier_ledger (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  supplier_id uuid not null references public.suppliers (id),
  operation_id uuid not null references public.stock_operations (id),
  kind text not null check (kind in ('opening_payable', 'opening_credit', 'purchase', 'payment',
    'return_credit', 'return_refund', 'return_replacement', 'claim_opened', 'claim_rejected', 'correction')),
  payable_change numeric(14, 2) not null default 0,
  credit_change numeric(14, 2) not null default 0,
  money numeric(14, 2) not null default 0,
  document_type text,
  document_id uuid,
  note text check (length(note) <= 500),
  actor_id uuid references public.employees (id)
);
create index supplier_ledger_supplier_idx on public.supplier_ledger (supplier_id, occurred_at, id);
create index supplier_ledger_operation_idx on public.supplier_ledger (operation_id);
create index supplier_ledger_document_idx on public.supplier_ledger (document_type, document_id);
create index supplier_ledger_actor_idx on public.supplier_ledger (actor_id);

create sequence public.purchase_return_seq;
-- settlement 'claim' is a warranty claim: the goods left with the supplier and
-- the outcome (replaced, refunded, credited or rejected) comes later.
create table public.purchase_returns (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('PR-' || lpad(nextval('public.purchase_return_seq')::text, 5, '0')),
  operation_id uuid not null references public.stock_operations (id),
  invoice_id uuid not null references public.purchase_invoices (id),
  supplier_id uuid references public.suppliers (id),
  settlement text not null check (settlement in ('refund', 'credit', 'replacement', 'claim')),
  status text not null check (status in ('settled', 'claim_open', 'claim_replaced', 'claim_refunded',
    'claim_credited', 'claim_rejected')),
  amount numeric(14, 2) not null check (amount >= 0),
  refund_method text check (refund_method in ('cash', 'bank_transfer', 'instapay', 'wallet')),
  reason text not null check (length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default now(),
  created_by uuid references public.employees (id),
  resolved_at timestamptz,
  resolved_by uuid references public.employees (id),
  resolution_note text check (length(resolution_note) <= 500),
  check ((settlement = 'claim') = (status like 'claim%')),
  check ((status = 'claim_open') = (resolved_at is null and settlement = 'claim'))
);
create index purchase_returns_invoice_idx on public.purchase_returns (invoice_id);
create index purchase_returns_supplier_idx on public.purchase_returns (supplier_id, created_at desc);
create index purchase_returns_status_idx on public.purchase_returns (status);
create index purchase_returns_operation_idx on public.purchase_returns (operation_id);
create index purchase_returns_created_by_idx on public.purchase_returns (created_by);
create index purchase_returns_resolved_by_idx on public.purchase_returns (resolved_by);

create table public.purchase_return_lines (
  id bigint generated always as identity primary key,
  return_id uuid not null references public.purchase_returns (id),
  invoice_line_id bigint not null references public.purchase_invoice_lines (id),
  product_id uuid not null references public.products (id),
  quantity_base numeric(14, 2) not null check (quantity_base > 0),
  bucket text not null check (bucket in ('available', 'damaged')),
  amount numeric(14, 2) not null check (amount >= 0),
  cost numeric(14, 2) not null check (cost >= 0)
);
create index purchase_return_lines_return_idx on public.purchase_return_lines (return_id);
create index purchase_return_lines_invoice_line_idx on public.purchase_return_lines (invoice_line_id);
create index purchase_return_lines_product_idx on public.purchase_return_lines (product_id);

create table public.purchase_attachments (
  id uuid primary key default gen_random_uuid(),
  document_type text not null check (document_type in ('purchase_invoice', 'purchase_return', 'purchase_order')),
  document_id uuid not null,
  storage_path text not null unique check (storage_path ~ '^[a-z_]+/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp|pdf)$'),
  file_name text not null check (length(btrim(file_name)) between 1 and 160),
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  uploaded_at timestamptz not null default now(),
  uploaded_by uuid references public.employees (id)
);
create index purchase_attachments_document_idx on public.purchase_attachments (document_type, document_id);
create index purchase_attachments_uploaded_by_idx on public.purchase_attachments (uploaded_by);

-- Helpers ---------------------------------------------------------------------

create function ash_private.cairo_today()
returns date language sql stable set search_path = ''
as $$ select (now() at time zone 'Africa/Cairo')::date; $$;

create function ash_private.money(value text)
returns numeric language plpgsql immutable set search_path = ''
as $$
declare amount numeric;
begin
  if value is null or btrim(value) = '' then return 0; end if;
  amount := value::numeric;
  if amount < 0 or amount <> round(amount, 2) or amount > 999999999 then
    raise exception 'ASH:invalid_amount' using errcode = 'P0001';
  end if;
  return amount;
exception when invalid_text_representation then
  raise exception 'ASH:invalid_amount' using errcode = 'P0001';
end;
$$;

create function ash_private.supplier_payable(target uuid)
returns numeric language sql stable security definer set search_path = ''
as $$ select coalesce(sum(payable_change), 0) from public.supplier_ledger where supplier_id = target; $$;

create function ash_private.supplier_credit(target uuid)
returns numeric language sql stable security definer set search_path = ''
as $$ select coalesce(sum(credit_change), 0) from public.supplier_ledger where supplier_id = target; $$;

create function ash_private.write_ledger(operation uuid, target uuid, entry_kind text, payable numeric,
  credit numeric, paid numeric, doc_type text, doc_id uuid, entry_note text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.supplier_ledger (supplier_id, operation_id, kind, payable_change, credit_change, money,
    document_type, document_id, note, actor_id)
  values (target, operation, entry_kind, coalesce(payable, 0), coalesce(credit, 0), coalesce(paid, 0),
    doc_type, doc_id, entry_note, auth.uid());
$$;

create function ash_private.write_funds(operation uuid, target_account text, movement_kind text, amount numeric,
  doc_type text, doc_id uuid, movement_note text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id, note)
  values (operation, target_account, movement_kind, amount, doc_type, doc_id, auth.uid(), movement_note);
$$;

-- Locks and returns a supplier. A creditor for unpaid goods needs a phone.
create function ash_private.lock_supplier(target uuid, creditor boolean)
returns public.suppliers language plpgsql security definer set search_path = ''
as $$
declare found_supplier public.suppliers;
begin
  select * into found_supplier from public.suppliers where id = target for update;
  if not found then raise exception 'ASH:supplier_not_found' using errcode = 'P0001'; end if;
  if creditor and found_supplier.phone is null then
    raise exception 'ASH:creditor_phone_required' using errcode = 'P0001';
  end if;
  return found_supplier;
end;
$$;

-- Suppliers -------------------------------------------------------------------

create function ash_private.save_supplier(payload jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  saved_id uuid := nullif(payload ->> 'id', '')::uuid;
  new_phone text := nullif(regexp_replace(coalesce(payload ->> 'phone', ''), '[\s-]', '', 'g'), '');
begin
  perform ash_private.require_permission('purchasing.manage');
  if jsonb_typeof(payload) is distinct from 'object' or ash_private.clean_text(payload ->> 'name') is null then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  if new_phone is not null and new_phone !~ '^\+?[0-9]{6,15}$' then
    raise exception 'ASH:invalid_phone' using errcode = 'P0001';
  end if;
  if saved_id is null then
    insert into public.suppliers (name, company, phone, address, notes, created_by, updated_by)
    values (ash_private.clean_text(payload ->> 'name'), ash_private.clean_text(payload ->> 'company'), new_phone,
      ash_private.clean_text(payload ->> 'address'), nullif(btrim(payload ->> 'notes'), ''), auth.uid(), auth.uid())
    returning id into saved_id;
  else
    -- A supplier still owed money keeps a phone so the creditor stays traceable.
    if new_phone is null and ash_private.supplier_payable(saved_id) > 0 then
      raise exception 'ASH:creditor_phone_required' using errcode = 'P0001';
    end if;
    update public.suppliers set
      name = ash_private.clean_text(payload ->> 'name'),
      company = ash_private.clean_text(payload ->> 'company'),
      phone = new_phone,
      address = ash_private.clean_text(payload ->> 'address'),
      notes = nullif(btrim(payload ->> 'notes'), ''),
      active = coalesce((payload ->> 'active')::boolean, active),
      updated_at = now(), updated_by = auth.uid()
    where id = saved_id;
    if not found then raise exception 'ASH:supplier_not_found' using errcode = 'P0001'; end if;
  end if;
  return saved_id;
exception when check_violation then
  raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- Resolves the supplier of a purchase payload: an existing id, or a quick
-- supplier created from {name, phone}.
create function ash_private.purchase_supplier(payload jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare quick jsonb := payload -> 'new_supplier';
begin
  if nullif(payload ->> 'supplier_id', '') is not null then
    if quick is not null then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
    return (payload ->> 'supplier_id')::uuid;
  end if;
  if quick is null or jsonb_typeof(quick) = 'null' then return null; end if;
  if ash_private.clean_text(quick ->> 'phone') is null then
    raise exception 'ASH:creditor_phone_required' using errcode = 'P0001';
  end if;
  return ash_private.save_supplier(jsonb_build_object('name', quick ->> 'name', 'phone', quick ->> 'phone'));
end;
$$;

-- Opening balances: an opening payable is an unpaid invoice without stock, so
-- it is paid like any other invoice. An opening credit is usable at payment.
create function ash_private.record_supplier_opening(target_supplier uuid, balance_kind text, amount numeric,
  note text, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  invoice uuid;
begin
  perform ash_private.require_permission('purchasing.manage');
  if balance_kind not in ('payable', 'credit') or amount is null or amount <= 0
    or amount <> round(amount, 2) or amount > 999999999 then
    raise exception 'ASH:invalid_amount' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('supplier_opening', key,
    jsonb_build_object('supplier', target_supplier, 'kind', balance_kind, 'amount', amount, 'note', note));
  if replay then return operation; end if;
  perform ash_private.lock_supplier(target_supplier, balance_kind = 'payable');
  if balance_kind = 'payable' then
    insert into public.purchase_invoices (kind, operation_id, supplier_id, invoice_date, items_total, total, status,
      note, created_by)
    values ('opening', operation, target_supplier, ash_private.cairo_today(), amount, amount, 'unpaid',
      ash_private.clean_note(note), auth.uid())
    returning id into invoice;
    perform ash_private.write_ledger(operation, target_supplier, 'opening_payable', amount, 0, 0,
      'purchase_invoice', invoice, ash_private.clean_note(note));
  else
    perform ash_private.write_ledger(operation, target_supplier, 'opening_credit', 0, amount, 0,
      null, null, ash_private.clean_note(note));
  end if;
  return operation;
end;
$$;

-- Purchase orders -------------------------------------------------------------

-- payload: {supplier_id, note, lines: [{product_id, unit_id, quantity, expected_price}]}
create function ash_private.create_purchase_order(payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  saved uuid;
  entry jsonb;
  item public.products;
  position smallint := 0;
begin
  perform ash_private.require_permission('purchasing.manage');
  if jsonb_typeof(payload -> 'lines') is distinct from 'array' or jsonb_array_length(payload -> 'lines') = 0
    or jsonb_array_length(payload -> 'lines') > 200 then
    raise exception 'ASH:lines_required' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('purchase_order', key, payload);
  if replay then return (select id from public.purchase_orders where operation_id = operation); end if;
  if nullif(payload ->> 'supplier_id', '') is null then
    raise exception 'ASH:supplier_required' using errcode = 'P0001';
  end if;
  perform ash_private.lock_supplier((payload ->> 'supplier_id')::uuid, false);
  insert into public.purchase_orders (operation_id, supplier_id, note, created_by)
  values (operation, (payload ->> 'supplier_id')::uuid, ash_private.clean_note(payload ->> 'note'), auth.uid())
  returning id into saved;
  for entry in select * from jsonb_array_elements(payload -> 'lines') loop
    position := position + 1;
    select * into item from public.products where id = (entry ->> 'product_id')::uuid;
    if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
    insert into public.purchase_order_lines (order_id, line_no, product_id, unit_id, quantity, quantity_base,
      expected_price)
    values (saved, position, item.id, coalesce((entry ->> 'unit_id')::smallint, item.base_unit_id),
      (entry ->> 'quantity')::numeric,
      ash_private.base_quantity(item, (entry ->> 'unit_id')::smallint, (entry ->> 'quantity')::numeric),
      nullif(ash_private.money(entry ->> 'expected_price'), 0));
  end loop;
  return saved;
exception when unique_violation then
  raise exception 'ASH:duplicate_line' using errcode = 'P0001';
end;
$$;

create function ash_private.close_purchase_order(target_order uuid, cancel boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare existing public.purchase_orders;
begin
  perform ash_private.require_permission('purchasing.manage');
  select * into existing from public.purchase_orders where id = target_order for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if existing.status <> 'open' then raise exception 'ASH:order_closed' using errcode = 'P0001'; end if;
  if cancel and exists (select from public.purchase_order_lines
      where order_id = target_order and quantity_received_base > 0) then
    raise exception 'ASH:order_has_receipts' using errcode = 'P0001';
  end if;
  update public.purchase_orders set status = case when cancel then 'cancelled' else 'closed' end,
    closed_at = now(), closed_by = auth.uid()
  where id = target_order;
end;
$$;

-- Purchase invoices -----------------------------------------------------------

-- Splits a total over weights so the shares add up exactly (4 decimals).
create function ash_private.split_amount(total numeric, weights numeric[])
returns numeric[] language plpgsql immutable set search_path = ''
as $$
declare
  result numeric[] := '{}';
  weight_sum numeric := 0;
  assigned numeric := 0;
  position integer;
  share numeric;
  count integer := coalesce(cardinality(weights), 0);
begin
  if count = 0 then return result; end if;
  select coalesce(sum(w), 0) into weight_sum from unnest(weights) as w;
  for position in 1..count loop
    if position = count then
      share := total - assigned;
    elsif weight_sum = 0 then
      share := round(total / count, 4);
    else
      share := round(total * weights[position] / weight_sum, 4);
    end if;
    assigned := assigned + share;
    result := result || share;
  end loop;
  return result;
end;
$$;

-- Records one payment that settles a whole invoice. The caller holds the
-- invoice lock. payment: {method, cash_source, credit_used, reference}.
create function ash_private.settle_invoice(operation uuid, invoice public.purchase_invoices, payment jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  credit numeric := ash_private.money(payment ->> 'credit_used');
  paid numeric;
  pay_method text := nullif(payment ->> 'method', '');
  source text := nullif(payment ->> 'cash_source', '');
  saved uuid;
begin
  if credit > invoice.total then raise exception 'ASH:credit_exceeds_total' using errcode = 'P0001'; end if;
  if credit > 0 then
    if invoice.supplier_id is null then raise exception 'ASH:supplier_required' using errcode = 'P0001'; end if;
    perform ash_private.lock_supplier(invoice.supplier_id, false);
    if credit > ash_private.supplier_credit(invoice.supplier_id) then
      raise exception 'ASH:insufficient_credit' using errcode = 'P0001';
    end if;
  end if;
  paid := invoice.total - credit;
  if paid > 0 then
    if pay_method is null or pay_method not in ('cash', 'bank_transfer', 'instapay', 'wallet') then
      raise exception 'ASH:payment_method_required' using errcode = 'P0001';
    end if;
    if (pay_method = 'cash') <> (source is not null) or source not in ('drawer', 'owner') then
      raise exception 'ASH:cash_source_required' using errcode = 'P0001';
    end if;
  else
    pay_method := null;
    source := null;
  end if;
  if invoice.total = 0 then return null; end if;
  insert into public.supplier_payments (operation_id, invoice_id, supplier_id, amount, credit_used, method,
    cash_source, reference, paid_by)
  values (operation, invoice.id, invoice.supplier_id, paid, credit, pay_method, source,
    ash_private.clean_text(payment ->> 'reference'), auth.uid())
  returning id into saved;
  if paid > 0 then
    if source = 'owner' then
      perform ash_private.write_funds(operation, 'cash', 'owner_deposit', paid, 'supplier_payment', saved,
        'دفع من جيب المالك لفاتورة ' || invoice.number);
    end if;
    perform ash_private.write_funds(operation, pay_method, 'supplier_payment', -paid, 'supplier_payment', saved,
      'فاتورة ' || invoice.number);
  end if;
  if invoice.supplier_id is not null then
    perform ash_private.write_ledger(operation, invoice.supplier_id, 'payment', -invoice.total, -credit, paid,
      'purchase_invoice', invoice.id, null);
  end if;
  update public.purchase_invoices set status = 'paid' where id = invoice.id;
  return saved;
end;
$$;

-- Confirms one delivery as a purchase invoice: stock, payable or payment and
-- funds movements post together. payload:
-- {supplier_id | new_supplier {name, phone} | supplier_label, supplier_invoice_number, order_id,
--  invoice_date, discount, transport_cost, shipping_cost, freight_treatment, note,
--  lines: [{product_id | product (save_product payload), unit_id, quantity, unit_price, line_discount,
--           order_line_id, serials, expires_on}],
--  payment: null (unpaid) | {method, cash_source, credit_used, reference}}
create function ash_private.confirm_purchase(payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  supplier uuid;
  invoice public.purchase_invoices;
  existing_order public.purchase_orders;
  order_line public.purchase_order_lines;
  entry jsonb;
  item public.products;
  target uuid;
  unit smallint;
  position integer := 0;
  line_count integer;
  product_ids uuid[] := '{}';
  units smallint[] := '{}';
  quantities numeric[] := '{}';
  bases numeric[] := '{}';
  prices numeric[] := '{}';
  line_discounts numeric[] := '{}';
  nets numeric[] := '{}';
  discount_shares numeric[];
  freight_shares numeric[];
  sum_items numeric := 0;
  invoice_discount numeric := ash_private.money(payload ->> 'discount');
  transport numeric := ash_private.money(payload ->> 'transport_cost');
  shipping numeric := ash_private.money(payload ->> 'shipping_cost');
  treatment text := coalesce(nullif(payload ->> 'freight_treatment', ''), 'inventory');
  paying boolean := coalesce(jsonb_typeof(payload -> 'payment') = 'object', false);
  invoice_day date := coalesce(nullif(payload ->> 'invoice_date', '')::date, ash_private.cairo_today());
  line_supplier numeric;
  landed numeric;
  saved_line bigint;
  order_lines bigint[] := '{}';
begin
  perform ash_private.require_permission('purchasing.manage');
  if jsonb_typeof(payload) is distinct from 'object' or jsonb_typeof(payload -> 'lines') is distinct from 'array'
    or jsonb_array_length(payload -> 'lines') = 0 then
    raise exception 'ASH:lines_required' using errcode = 'P0001';
  end if;
  line_count := jsonb_array_length(payload -> 'lines');
  if line_count > 200 or treatment not in ('inventory', 'expense') then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  if invoice_day > ash_private.cairo_today() or invoice_day < ash_private.cairo_today() - 366 then
    raise exception 'ASH:invalid_date' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('purchase', key, payload);
  if replay then
    select id into target from public.purchase_invoices where operation_id = operation;
    return target;
  end if;

  supplier := ash_private.purchase_supplier(payload);
  if supplier is not null then
    perform ash_private.lock_supplier(supplier, not paying);
  elsif not paying then
    raise exception 'ASH:creditor_required' using errcode = 'P0001';
  end if;

  if nullif(payload ->> 'order_id', '') is not null then
    select * into existing_order from public.purchase_orders where id = (payload ->> 'order_id')::uuid for update;
    if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
    if existing_order.status <> 'open' then raise exception 'ASH:order_closed' using errcode = 'P0001'; end if;
    if existing_order.supplier_id is distinct from supplier then
      raise exception 'ASH:order_supplier_mismatch' using errcode = 'P0001';
    end if;
  end if;

  -- First pass: resolve products, quantities and line amounts.
  for entry in select * from jsonb_array_elements(payload -> 'lines') loop
    target := nullif(entry ->> 'product_id', '')::uuid;
    if target is null and jsonb_typeof(entry -> 'product') = 'object' then
      target := ash_private.save_product(entry -> 'product');
    end if;
    item := ash_private.lock_product(target);
    unit := coalesce(nullif(entry ->> 'unit_id', '')::smallint, item.base_unit_id);
    product_ids := product_ids || item.id;
    units := units || unit;
    quantities := quantities || (entry ->> 'quantity')::numeric;
    bases := bases || ash_private.base_quantity(item, unit, (entry ->> 'quantity')::numeric);
    prices := prices || ash_private.money(entry ->> 'unit_price');
    line_discounts := line_discounts || ash_private.money(entry ->> 'line_discount');
    if round((entry ->> 'quantity')::numeric * prices[cardinality(prices)], 2) < line_discounts[cardinality(line_discounts)] then
      raise exception 'ASH:discount_exceeds_amount' using errcode = 'P0001';
    end if;
    nets := nets || (round((entry ->> 'quantity')::numeric * prices[cardinality(prices)], 2)
      - line_discounts[cardinality(line_discounts)]);
    sum_items := sum_items + nets[cardinality(nets)];
  end loop;
  if invoice_discount > sum_items then
    raise exception 'ASH:discount_exceeds_amount' using errcode = 'P0001';
  end if;
  discount_shares := ash_private.split_amount(invoice_discount, nets);
  freight_shares := ash_private.split_amount(case when treatment = 'inventory' then transport + shipping else 0 end,
    case when sum_items = 0 then bases else nets end);

  insert into public.purchase_invoices (operation_id, supplier_id, supplier_label, supplier_invoice_number,
    order_id, invoice_date, items_total, discount, transport_cost, shipping_cost, freight_treatment, total,
    status, note, created_by)
  values (operation, supplier,
    case when supplier is null then ash_private.clean_text(payload ->> 'supplier_label') end,
    ash_private.clean_text(payload ->> 'supplier_invoice_number'), existing_order.id, invoice_day,
    sum_items, invoice_discount, transport, shipping, treatment,
    sum_items - invoice_discount + transport + shipping,
    case when paying or sum_items - invoice_discount + transport + shipping = 0 then 'paid' else 'unpaid' end,
    ash_private.clean_note(payload ->> 'note'),
    auth.uid())
  returning * into invoice;

  -- Second pass: lines, lots and order receipts.
  for entry in select * from jsonb_array_elements(payload -> 'lines') loop
    position := position + 1;
    select * into item from public.products where id = product_ids[position];
    line_supplier := nets[position] - discount_shares[position];
    landed := line_supplier + freight_shares[position];
    order_line := null;
    if nullif(entry ->> 'order_line_id', '') is not null then
      if existing_order.id is null then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
      select * into order_line from public.purchase_order_lines
        where id = (entry ->> 'order_line_id')::bigint and order_id = existing_order.id for update;
      if not found or order_line.product_id <> item.id then
        raise exception 'ASH:order_line_mismatch' using errcode = 'P0001';
      end if;
      if (entry ->> 'order_line_id')::bigint = any (order_lines) then
        raise exception 'ASH:duplicate_line' using errcode = 'P0001';
      end if;
      order_lines := order_lines || order_line.id;
      if order_line.quantity_received_base + bases[position] > order_line.quantity_base then
        raise exception 'ASH:order_exceeded' using errcode = 'P0001';
      end if;
      update public.purchase_order_lines set quantity_received_base = quantity_received_base + bases[position]
        where id = order_line.id;
    end if;
    insert into public.purchase_invoice_lines (invoice_id, line_no, product_id, unit_id, quantity, quantity_base,
      unit_price, line_discount, net_amount, supplier_amount, landed_amount, unit_cost, order_line_id)
    values (invoice.id, position, item.id, units[position], quantities[position], bases[position], prices[position],
      line_discounts[position], nets[position], line_supplier, landed, round(landed / bases[position], 4),
      order_line.id)
    returning id into saved_line;
    perform ash_private.receive_stock(operation, item, bases[position], round(landed / bases[position], 4),
      'purchase', 'purchase',
      array(select jsonb_array_elements_text(coalesce(entry -> 'serials', '[]'::jsonb))),
      nullif(entry ->> 'expires_on', '')::date, null, null, null);
    update public.stock_lots set purchase_line_id = saved_line
      where operation_id = operation and product_id = item.id and purchase_line_id is null;
  end loop;
  update public.inventory_movements set document_type = 'purchase_invoice', document_id = invoice.id
    where operation_id = operation;

  if existing_order.id is not null and not exists (select from public.purchase_order_lines
      where order_id = existing_order.id and quantity_received_base < quantity_base) then
    update public.purchase_orders set status = 'received', closed_at = now(), closed_by = auth.uid()
      where id = existing_order.id;
  end if;

  if supplier is not null then
    perform ash_private.write_ledger(operation, supplier, 'purchase', invoice.total, 0, 0,
      'purchase_invoice', invoice.id, null);
  end if;
  if paying then
    perform ash_private.settle_invoice(operation, invoice, payload -> 'payment');
  end if;
  return invoice.id;
end;
$$;

-- Pays a whole unpaid invoice later (all or nothing).
create function ash_private.pay_purchase_invoice(target_invoice uuid, payment jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  invoice public.purchase_invoices;
begin
  perform ash_private.require_permission('purchasing.manage');
  if jsonb_typeof(payment) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('supplier_payment', key,
    jsonb_build_object('invoice', target_invoice, 'payment', payment));
  if replay then
    return (select id from public.supplier_payments where operation_id = operation);
  end if;
  select * into invoice from public.purchase_invoices where id = target_invoice for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if invoice.status = 'paid' then raise exception 'ASH:already_paid' using errcode = 'P0001'; end if;
  return ash_private.settle_invoice(operation, invoice, payment);
end;
$$;

-- Corrections -----------------------------------------------------------------

-- changes: {supplier_invoice_number, invoice_date, note} always; and, only on
-- an unpaid invoice whose received stock is untouched and never returned,
-- {discount, transport_cost, shipping_cost, freight_treatment,
--  lines: [{id, quantity, unit_price, line_discount}]}.
create function ash_private.correct_purchase_invoice(target_invoice uuid, changes jsonb, reason text, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  invoice public.purchase_invoices;
  before_state jsonb;
  after_state jsonb;
  financial boolean := changes ?| array['discount', 'transport_cost', 'shipping_cost', 'freight_treatment', 'lines'];
  line public.purchase_invoice_lines;
  entry jsonb;
  item public.products;
  lot public.stock_lots;
  ids bigint[] := '{}';
  bases numeric[] := '{}';
  quantities numeric[] := '{}';
  prices numeric[] := '{}';
  line_discounts numeric[] := '{}';
  nets numeric[] := '{}';
  discount_shares numeric[];
  freight_shares numeric[];
  sum_items numeric := 0;
  invoice_discount numeric;
  transport numeric;
  shipping numeric;
  treatment text;
  position integer := 0;
  line_supplier numeric;
  landed numeric;
  new_day date;
  new_total numeric;
begin
  perform ash_private.require_permission('purchasing.manage');
  if ash_private.clean_note(reason) is null then raise exception 'ASH:note_required' using errcode = 'P0001'; end if;
  if jsonb_typeof(changes) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('purchase_correction', key,
    jsonb_build_object('invoice', target_invoice, 'changes', changes, 'reason', reason));
  if replay then return operation; end if;
  select * into invoice from public.purchase_invoices where id = target_invoice for update;
  if not found or invoice.kind <> 'purchase' then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;

  before_state := to_jsonb(invoice) || jsonb_build_object('lines', (select coalesce(jsonb_agg(to_jsonb(l) order by l.line_no), '[]')
    from public.purchase_invoice_lines as l where l.invoice_id = invoice.id));

  if changes ? 'invoice_date' then
    new_day := coalesce(nullif(changes ->> 'invoice_date', '')::date, invoice.invoice_date);
    if new_day > ash_private.cairo_today() or new_day < ash_private.cairo_today() - 366 then
      raise exception 'ASH:invalid_date' using errcode = 'P0001';
    end if;
  else
    new_day := invoice.invoice_date;
  end if;
  update public.purchase_invoices set
    supplier_invoice_number = case when changes ? 'supplier_invoice_number'
      then ash_private.clean_text(changes ->> 'supplier_invoice_number') else supplier_invoice_number end,
    invoice_date = new_day,
    note = case when changes ? 'note' then ash_private.clean_note(changes ->> 'note') else note end
  where id = invoice.id;

  if financial then
    if invoice.status = 'paid' then raise exception 'ASH:invoice_paid' using errcode = 'P0001'; end if;
    if exists (select from public.purchase_returns as r where r.invoice_id = invoice.id) then
      raise exception 'ASH:invoice_has_returns' using errcode = 'P0001';
    end if;
    -- Any stock already sold, damaged, adjusted or counted would make a cost
    -- change rewrite history, so the whole invoice must be untouched.
    if exists (select from public.stock_lots as l join public.purchase_invoice_lines as pl on pl.id = l.purchase_line_id
        where pl.invoice_id = invoice.id and (l.quantity_available <> l.quantity_received or l.quantity_damaged <> 0)) then
      raise exception 'ASH:stock_already_used' using errcode = 'P0001';
    end if;
    invoice_discount := case when changes ? 'discount' then ash_private.money(changes ->> 'discount') else invoice.discount end;
    transport := case when changes ? 'transport_cost' then ash_private.money(changes ->> 'transport_cost') else invoice.transport_cost end;
    shipping := case when changes ? 'shipping_cost' then ash_private.money(changes ->> 'shipping_cost') else invoice.shipping_cost end;
    treatment := coalesce(nullif(changes ->> 'freight_treatment', ''), invoice.freight_treatment);
    if treatment not in ('inventory', 'expense') then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;

    for line in select * from public.purchase_invoice_lines where invoice_id = invoice.id order by line_no loop
      select value into entry from jsonb_array_elements(coalesce(changes -> 'lines', '[]')) as value
        where (value ->> 'id')::bigint = line.id;
      item := ash_private.lock_product(line.product_id);
      ids := ids || line.id;
      quantities := quantities || coalesce((entry ->> 'quantity')::numeric, line.quantity);
      bases := bases || ash_private.base_quantity(item, line.unit_id, coalesce((entry ->> 'quantity')::numeric, line.quantity));
      if item.serialized and bases[cardinality(bases)] <> line.quantity_base then
        raise exception 'ASH:serialized_correction' using errcode = 'P0001';
      end if;
      prices := prices || case when entry ? 'unit_price' then ash_private.money(entry ->> 'unit_price') else line.unit_price end;
      line_discounts := line_discounts || case when entry ? 'line_discount' then ash_private.money(entry ->> 'line_discount') else line.line_discount end;
      if round(quantities[cardinality(quantities)] * prices[cardinality(prices)], 2) < line_discounts[cardinality(line_discounts)] then
        raise exception 'ASH:discount_exceeds_amount' using errcode = 'P0001';
      end if;
      nets := nets || (round(quantities[cardinality(quantities)] * prices[cardinality(prices)], 2) - line_discounts[cardinality(line_discounts)]);
      sum_items := sum_items + nets[cardinality(nets)];
      entry := null;
    end loop;
    if exists (select from jsonb_array_elements(coalesce(changes -> 'lines', '[]')) as value
        where not ((value ->> 'id')::bigint = any (ids))) then
      raise exception 'ASH:invalid' using errcode = 'P0001';
    end if;
    if invoice_discount > sum_items then raise exception 'ASH:discount_exceeds_amount' using errcode = 'P0001'; end if;
    discount_shares := ash_private.split_amount(invoice_discount, nets);
    freight_shares := ash_private.split_amount(case when treatment = 'inventory' then transport + shipping else 0 end,
      case when sum_items = 0 then bases else nets end);

    for line in select * from public.purchase_invoice_lines where invoice_id = invoice.id order by line_no loop
      position := position + 1;
      line_supplier := nets[position] - discount_shares[position];
      landed := line_supplier + freight_shares[position];
      if line.order_line_id is not null then
        update public.purchase_order_lines
          set quantity_received_base = quantity_received_base - line.quantity_base + bases[position]
          where id = line.order_line_id;
      end if;
      update public.purchase_invoice_lines set quantity = quantities[position], quantity_base = bases[position],
        unit_price = prices[position], line_discount = line_discounts[position], net_amount = nets[position],
        supplier_amount = line_supplier, landed_amount = landed, unit_cost = round(landed / bases[position], 4)
      where id = line.id;
      -- Append-only ledger: reverse the old lot posting and post the new one.
      for lot in select * from public.stock_lots where purchase_line_id = line.id for update loop
        if lot.unit_cost <> round(landed / bases[position], 4) or lot.quantity_received <> bases[position] then
          insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity, unit_cost,
            note, document_type, document_id, actor_id)
          values (operation, lot.product_id, lot.id, 'purchase_correction', 'available', -lot.quantity_received,
            lot.unit_cost, ash_private.clean_note(reason), 'purchase_invoice', invoice.id, auth.uid());
          update public.stock_lots set unit_cost = round(landed / bases[position], 4),
            quantity_received = case when serial_number is null then bases[position] else 1 end,
            quantity_available = case when serial_number is null then bases[position] else 1 end
          where id = lot.id
          returning * into lot;
          insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity, unit_cost,
            note, document_type, document_id, actor_id)
          values (operation, lot.product_id, lot.id, 'purchase_correction', 'available', lot.quantity_received,
            lot.unit_cost, ash_private.clean_note(reason), 'purchase_invoice', invoice.id, auth.uid());
        end if;
      end loop;
    end loop;
    new_total := sum_items - invoice_discount + transport + shipping;
    update public.purchase_invoices set items_total = sum_items, discount = invoice_discount,
      transport_cost = transport, shipping_cost = shipping, freight_treatment = treatment, total = new_total
    where id = invoice.id;
    if new_total <> invoice.total then
      perform ash_private.write_ledger(operation, invoice.supplier_id, 'correction', new_total - invoice.total, 0, 0,
        'purchase_invoice', invoice.id, ash_private.clean_note(reason));
    end if;
    if invoice.order_id is not null then
      update public.purchase_orders set
        status = case when exists (select from public.purchase_order_lines where order_id = invoice.order_id
          and quantity_received_base < quantity_base) then 'open' else 'received' end,
        closed_at = case when exists (select from public.purchase_order_lines where order_id = invoice.order_id
          and quantity_received_base < quantity_base) then null else coalesce(closed_at, now()) end,
        closed_by = case when exists (select from public.purchase_order_lines where order_id = invoice.order_id
          and quantity_received_base < quantity_base) then null else coalesce(closed_by, auth.uid()) end
      where id = invoice.order_id and status in ('open', 'received');
    end if;
  end if;

  select * into invoice from public.purchase_invoices where id = invoice.id;
  after_state := to_jsonb(invoice) || jsonb_build_object('lines', (select coalesce(jsonb_agg(to_jsonb(l) order by l.line_no), '[]')
    from public.purchase_invoice_lines as l where l.invoice_id = invoice.id));
  if after_state - 'revision' = before_state - 'revision' then
    raise exception 'ASH:no_changes' using errcode = 'P0001';
  end if;
  update public.purchase_invoices set revision = revision + 1 where id = invoice.id;
  insert into public.purchase_invoice_revisions (invoice_id, revision, operation_id, reason, before, after, changed_by)
  values (invoice.id, invoice.revision + 1, operation, ash_private.clean_note(reason), before_state, after_state, auth.uid());
  return operation;
exception when check_violation then
  raise exception 'ASH:order_exceeded' using errcode = 'P0001';
end;
$$;

-- Returns ---------------------------------------------------------------------

-- Takes stock from the lots one purchase line brought in, oldest first, or
-- the named serials. Returns the portions taken.
create function ash_private.take_line_stock(operation uuid, item public.products, line_id bigint, amount numeric,
  from_bucket text, serials text[], doc_id uuid)
returns table (lot_id uuid, quantity numeric, unit_cost numeric)
language plpgsql security definer set search_path = ''
as $$
declare
  lot public.stock_lots;
  remaining numeric := amount;
  portion numeric;
  wanted text[];
begin
  if from_bucket not in ('available', 'damaged') then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if item.serialized then
    wanted := ash_private.clean_serials(serials);
    if cardinality(wanted) <> amount then raise exception 'ASH:serials_required' using errcode = 'P0001'; end if;
  elsif cardinality(serials) > 0 then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  for lot in
    select * from public.stock_lots as candidate
    where candidate.purchase_line_id = line_id
      and case from_bucket when 'available' then candidate.quantity_available else candidate.quantity_damaged end > 0
      and (not item.serialized or upper(candidate.serial_number) = any (wanted))
    order by candidate.received_at, candidate.sequence
    for update
  loop
    exit when remaining = 0;
    portion := least(remaining, case from_bucket when 'available' then lot.quantity_available else lot.quantity_damaged end);
    update public.stock_lots set
      quantity_available = quantity_available - case when from_bucket = 'available' then portion else 0 end,
      quantity_damaged = quantity_damaged - case when from_bucket = 'damaged' then portion else 0 end
    where id = lot.id;
    insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity, unit_cost,
      document_type, document_id, actor_id)
    values (operation, item.id, lot.id, 'purchase_return', from_bucket, -portion, lot.unit_cost,
      'purchase_return', doc_id, auth.uid());
    lot_id := lot.id;
    quantity := portion;
    unit_cost := lot.unit_cost;
    return next;
    remaining := remaining - portion;
  end loop;
  if remaining > 0 then raise exception 'ASH:insufficient_returnable' using errcode = 'P0001'; end if;
end;
$$;

-- Receives replacement units for a return line: same product and quantity,
-- at the cost of the units that went back, linked to the original line.
create function ash_private.receive_replacement(operation uuid, return_line public.purchase_return_lines,
  serials text[], doc_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare item public.products;
begin
  item := ash_private.lock_product(return_line.product_id);
  perform ash_private.receive_stock(operation, item, return_line.quantity_base,
    round(return_line.cost / return_line.quantity_base, 4), 'purchase', 'purchase_replacement',
    coalesce(serials, '{}'), null, null, null, null);
  update public.stock_lots set purchase_line_id = return_line.invoice_line_id
    where operation_id = operation and product_id = item.id and purchase_line_id is null;
  update public.inventory_movements set document_type = 'purchase_return', document_id = doc_id
    where operation_id = operation and document_id is null;
end;
$$;

-- Pays or credits a return's value. The caller holds the needed locks.
create function ash_private.settle_return(operation uuid, returned public.purchase_returns, method text, credit boolean)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if credit then
    if returned.supplier_id is null then raise exception 'ASH:supplier_required' using errcode = 'P0001'; end if;
    perform ash_private.write_ledger(operation, returned.supplier_id, 'return_credit', 0, returned.amount, 0,
      'purchase_return', returned.id, null);
  else
    if method is null or method not in ('cash', 'bank_transfer', 'instapay', 'wallet') then
      raise exception 'ASH:payment_method_required' using errcode = 'P0001';
    end if;
    if returned.amount > 0 then
      perform ash_private.write_funds(operation, method, 'supplier_refund', returned.amount, 'purchase_return',
        returned.id, 'مرتجع ' || returned.number);
    end if;
    if returned.supplier_id is not null then
      perform ash_private.write_ledger(operation, returned.supplier_id, 'return_refund', 0, 0, -returned.amount,
        'purchase_return', returned.id, null);
    end if;
  end if;
end;
$$;

-- Returns goods from one purchase invoice. payload:
-- {settlement: refund | credit | replacement | claim, refund_method, reason,
--  lines: [{line_id, unit_id, quantity, bucket, serials, replacement_serials}]}
-- An unpaid invoice can be credited, replaced or claimed but not refunded.
create function ash_private.return_purchase(target_invoice uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  invoice public.purchase_invoices;
  returned public.purchase_returns;
  settle text := payload ->> 'settlement';
  entry jsonb;
  line public.purchase_invoice_lines;
  item public.products;
  quantity_base numeric;
  portion record;
  cost numeric;
  saved_line public.purchase_return_lines;
  total numeric := 0;
begin
  perform ash_private.require_permission('purchasing.manage');
  if settle is null or settle not in ('refund', 'credit', 'replacement', 'claim')
    or jsonb_typeof(payload -> 'lines') is distinct from 'array' or jsonb_array_length(payload -> 'lines') = 0 then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  if ash_private.clean_note(payload ->> 'reason') is null then
    raise exception 'ASH:note_required' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('purchase_return', key,
    jsonb_build_object('invoice', target_invoice, 'payload', payload));
  if replay then return (select id from public.purchase_returns where operation_id = operation); end if;
  select * into invoice from public.purchase_invoices where id = target_invoice for update;
  if not found or invoice.kind <> 'purchase' then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if settle = 'refund' and invoice.status <> 'paid' then
    raise exception 'ASH:refund_unpaid' using errcode = 'P0001';
  end if;
  if settle = 'credit' and invoice.supplier_id is null then
    raise exception 'ASH:supplier_required' using errcode = 'P0001';
  end if;
  if invoice.supplier_id is not null then perform ash_private.lock_supplier(invoice.supplier_id, false); end if;

  insert into public.purchase_returns (operation_id, invoice_id, supplier_id, settlement, status, amount,
    refund_method, reason, created_by)
  values (operation, invoice.id, invoice.supplier_id, settle,
    case when settle = 'claim' then 'claim_open' else 'settled' end, 0,
    case when settle = 'refund' then nullif(payload ->> 'refund_method', '') end,
    ash_private.clean_note(payload ->> 'reason'), auth.uid())
  returning * into returned;

  for entry in select * from jsonb_array_elements(payload -> 'lines') loop
    select * into line from public.purchase_invoice_lines
      where id = (entry ->> 'line_id')::bigint and invoice_id = invoice.id;
    if not found then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
    item := ash_private.lock_product(line.product_id);
    quantity_base := ash_private.base_quantity(item, nullif(entry ->> 'unit_id', '')::smallint,
      (entry ->> 'quantity')::numeric);
    cost := 0;
    for portion in select * from ash_private.take_line_stock(operation, item, line.id, quantity_base,
        coalesce(nullif(entry ->> 'bucket', ''), 'available'),
        array(select jsonb_array_elements_text(coalesce(entry -> 'serials', '[]'::jsonb))), returned.id) loop
      cost := cost + portion.quantity * portion.unit_cost;
    end loop;
    insert into public.purchase_return_lines (return_id, invoice_line_id, product_id, quantity_base, bucket, amount, cost)
    values (returned.id, line.id, item.id, quantity_base, coalesce(nullif(entry ->> 'bucket', ''), 'available'),
      round(line.supplier_amount * quantity_base / line.quantity_base, 2), round(cost, 2))
    returning * into saved_line;
    total := total + saved_line.amount;
    if settle = 'replacement' then
      perform ash_private.receive_replacement(operation, saved_line,
        array(select jsonb_array_elements_text(coalesce(entry -> 'replacement_serials', '[]'::jsonb))), returned.id);
    end if;
  end loop;
  update public.purchase_returns set amount = total where id = returned.id returning * into returned;

  if settle in ('refund', 'credit') then
    perform ash_private.settle_return(operation, returned, returned.refund_method, settle = 'credit');
  elsif invoice.supplier_id is not null then
    perform ash_private.write_ledger(operation, invoice.supplier_id,
      case when settle = 'replacement' then 'return_replacement' else 'claim_opened' end, 0, 0, 0,
      'purchase_return', returned.id, null);
  end if;
  return returned.id;
end;
$$;

-- Closes an open warranty claim. resolution: replaced | refunded | credited | rejected.
-- replacement_serials: {"<return line id>": ["SN", ...]} for serialized items.
-- Rejected goods come back as damaged stock on their original lots.
create function ash_private.resolve_purchase_claim(target_return uuid, resolution text, refund_method text,
  replacement_serials jsonb, note text, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  returned public.purchase_returns;
  invoice public.purchase_invoices;
  return_line public.purchase_return_lines;
  movement record;
begin
  perform ash_private.require_permission('purchasing.manage');
  if resolution not in ('replaced', 'refunded', 'credited', 'rejected') then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('purchase_claim', key,
    jsonb_build_object('return', target_return, 'resolution', resolution, 'method', refund_method,
      'serials', replacement_serials, 'note', note));
  if replay then return operation; end if;
  select * into returned from public.purchase_returns where id = target_return for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if returned.status <> 'claim_open' then raise exception 'ASH:claim_closed' using errcode = 'P0001'; end if;
  select * into invoice from public.purchase_invoices where id = returned.invoice_id for update;
  if resolution = 'refunded' and invoice.status <> 'paid' then
    raise exception 'ASH:refund_unpaid' using errcode = 'P0001';
  end if;
  if returned.supplier_id is not null then perform ash_private.lock_supplier(returned.supplier_id, false); end if;

  if resolution = 'replaced' then
    for return_line in select * from public.purchase_return_lines where return_id = returned.id order by id loop
      perform ash_private.receive_replacement(operation, return_line,
        array(select jsonb_array_elements_text(coalesce(replacement_serials -> return_line.id::text, '[]'::jsonb))),
        returned.id);
    end loop;
  elsif resolution = 'rejected' then
    for movement in select m.product_id, m.lot_id, -m.quantity as quantity, m.unit_cost
        from public.inventory_movements as m
        where m.document_type = 'purchase_return' and m.document_id = returned.id and m.kind = 'purchase_return'
        order by m.id loop
      perform ash_private.lock_product(movement.product_id);
      update public.stock_lots set quantity_damaged = quantity_damaged + movement.quantity where id = movement.lot_id;
      insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity, unit_cost,
        note, document_type, document_id, actor_id)
      values (operation, movement.product_id, movement.lot_id, 'claim_rejected', 'damaged', movement.quantity,
        movement.unit_cost, ash_private.clean_note(note), 'purchase_return', returned.id, auth.uid());
    end loop;
  else
    perform ash_private.settle_return(operation, returned, refund_method, resolution = 'credited');
  end if;
  if resolution in ('replaced', 'rejected') and returned.supplier_id is not null then
    perform ash_private.write_ledger(operation, returned.supplier_id,
      case resolution when 'replaced' then 'return_replacement' else 'claim_rejected' end, 0, 0, 0,
      'purchase_return', returned.id, ash_private.clean_note(note));
  end if;
  update public.purchase_returns set status = 'claim_' || resolution, resolved_at = now(), resolved_by = auth.uid(),
    resolution_note = ash_private.clean_note(note),
    refund_method = case when resolution = 'refunded' then resolve_purchase_claim.refund_method end
  where id = returned.id;
  return operation;
end;
$$;

-- Attachments -----------------------------------------------------------------

-- The file is uploaded to the private bucket first; this records it.
create function ash_private.add_purchase_attachment(doc_type text, doc_id uuid, path text, original_name text,
  mime text, size integer)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  saved uuid;
  known boolean;
begin
  perform ash_private.require_permission('purchasing.manage');
  known := case doc_type
      when 'purchase_invoice' then exists (select from public.purchase_invoices where id = doc_id)
      when 'purchase_return' then exists (select from public.purchase_returns where id = doc_id)
      when 'purchase_order' then exists (select from public.purchase_orders where id = doc_id)
      else false end;
  if not known then
    raise exception 'ASH:not_found' using errcode = 'P0001';
  end if;
  if split_part(path, '/', 1) <> doc_type or split_part(path, '/', 2) <> doc_id::text then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  insert into public.purchase_attachments (document_type, document_id, storage_path, file_name, content_type,
    size_bytes, uploaded_by)
  values (doc_type, doc_id, path, ash_private.clean_text(original_name), mime, size, auth.uid())
  returning id into saved;
  return saved;
exception when check_violation then
  raise exception 'ASH:invalid_file' using errcode = 'P0001';
end;
$$;

-- Reads -----------------------------------------------------------------------

-- Balances per supplier, optionally as of a moment (for statements).
create function ash_private.supplier_balances(as_of timestamptz)
returns table (supplier_id uuid, payable numeric, credit numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform ash_private.require_permission('purchasing.manage');
  return query
    select supplier.id, coalesce(sum(entry.payable_change), 0)::numeric, coalesce(sum(entry.credit_change), 0)::numeric
    from public.suppliers as supplier
    left join public.supplier_ledger as entry on entry.supplier_id = supplier.id
      and (as_of is null or entry.occurred_at < as_of)
    group by supplier.id;
end;
$$;

-- Row-level security ----------------------------------------------------------

alter table public.suppliers enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_lines enable row level security;
alter table public.purchase_invoices enable row level security;
alter table public.purchase_invoice_lines enable row level security;
alter table public.purchase_invoice_revisions enable row level security;
alter table public.supplier_payments enable row level security;
alter table public.fund_movements enable row level security;
alter table public.supplier_ledger enable row level security;
alter table public.purchase_returns enable row level security;
alter table public.purchase_return_lines enable row level security;
alter table public.purchase_attachments enable row level security;

create policy supplier_read on public.suppliers for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy purchase_order_read on public.purchase_orders for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy purchase_order_line_read on public.purchase_order_lines for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy purchase_invoice_read on public.purchase_invoices for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy purchase_invoice_line_read on public.purchase_invoice_lines for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy purchase_revision_read on public.purchase_invoice_revisions for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy supplier_payment_read on public.supplier_payments for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy fund_movement_read on public.fund_movements for select to authenticated
  using ((select ash_private.has_permission('finance.manage')));
create policy supplier_ledger_read on public.supplier_ledger for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy purchase_return_read on public.purchase_returns for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy purchase_return_line_read on public.purchase_return_lines for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));
create policy purchase_attachment_read on public.purchase_attachments for select to authenticated
  using ((select ash_private.has_permission('purchasing.manage')));

revoke all on public.suppliers, public.purchase_orders, public.purchase_order_lines, public.purchase_invoices,
  public.purchase_invoice_lines, public.purchase_invoice_revisions, public.supplier_payments, public.fund_movements,
  public.supplier_ledger, public.purchase_returns, public.purchase_return_lines, public.purchase_attachments
  from public, anon, authenticated;
grant select on public.suppliers, public.purchase_orders, public.purchase_order_lines, public.purchase_invoices,
  public.purchase_invoice_lines, public.purchase_invoice_revisions, public.supplier_payments, public.fund_movements,
  public.supplier_ledger, public.purchase_returns, public.purchase_return_lines, public.purchase_attachments
  to authenticated;
revoke all on sequence public.purchase_order_seq, public.purchase_invoice_seq, public.supplier_payment_seq,
  public.purchase_return_seq from public, anon, authenticated;

-- Private storage for purchase attachments (images and PDFs, 10 MB).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('purchase-attachments', 'purchase-attachments', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;
create policy purchase_attachment_object_read on storage.objects for select to authenticated
  using (bucket_id = 'purchase-attachments' and (select ash_private.has_permission('purchasing.manage')));
create policy purchase_attachment_object_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'purchase-attachments' and (select ash_private.has_permission('purchasing.manage')));

-- Public command wrappers -----------------------------------------------------

create function public.save_supplier(payload jsonb)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.save_supplier(payload); $$;
create function public.record_supplier_opening(target_supplier uuid, balance_kind text, amount numeric,
  note text, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.record_supplier_opening(target_supplier, balance_kind, amount, note, key); $$;
create function public.create_purchase_order(payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.create_purchase_order(payload, key); $$;
create function public.close_purchase_order(target_order uuid, cancel boolean)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.close_purchase_order(target_order, cancel); $$;
create function public.confirm_purchase(payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.confirm_purchase(payload, key); $$;
create function public.pay_purchase_invoice(target_invoice uuid, payment jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.pay_purchase_invoice(target_invoice, payment, key); $$;
create function public.correct_purchase_invoice(target_invoice uuid, changes jsonb, reason text, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.correct_purchase_invoice(target_invoice, changes, reason, key); $$;
create function public.return_purchase(target_invoice uuid, payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.return_purchase(target_invoice, payload, key); $$;
create function public.resolve_purchase_claim(target_return uuid, resolution text, refund_method text,
  replacement_serials jsonb, note text, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.resolve_purchase_claim(target_return, resolution, refund_method, replacement_serials, note, key); $$;
create function public.add_purchase_attachment(doc_type text, doc_id uuid, path text, original_name text,
  mime text, size integer)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.add_purchase_attachment(doc_type, doc_id, path, original_name, mime, size); $$;
create function public.supplier_balances(as_of timestamptz)
returns table (supplier_id uuid, payable numeric, credit numeric)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.supplier_balances(as_of); $$;

revoke execute on function ash_private.cairo_today(), ash_private.money(text), ash_private.supplier_payable(uuid),
  ash_private.supplier_credit(uuid),
  ash_private.write_ledger(uuid, uuid, text, numeric, numeric, numeric, text, uuid, text),
  ash_private.write_funds(uuid, text, text, numeric, text, uuid, text),
  ash_private.lock_supplier(uuid, boolean), ash_private.purchase_supplier(jsonb),
  ash_private.split_amount(numeric, numeric[]),
  ash_private.settle_invoice(uuid, public.purchase_invoices, jsonb),
  ash_private.take_line_stock(uuid, public.products, bigint, numeric, text, text[], uuid),
  ash_private.receive_replacement(uuid, public.purchase_return_lines, text[], uuid),
  ash_private.settle_return(uuid, public.purchase_returns, text, boolean),
  ash_private.save_supplier(jsonb),
  ash_private.record_supplier_opening(uuid, text, numeric, text, uuid),
  ash_private.create_purchase_order(jsonb, uuid), ash_private.close_purchase_order(uuid, boolean),
  ash_private.confirm_purchase(jsonb, uuid), ash_private.pay_purchase_invoice(uuid, jsonb, uuid),
  ash_private.correct_purchase_invoice(uuid, jsonb, text, uuid), ash_private.return_purchase(uuid, jsonb, uuid),
  ash_private.resolve_purchase_claim(uuid, text, text, jsonb, text, uuid),
  ash_private.add_purchase_attachment(text, uuid, text, text, text, integer),
  ash_private.supplier_balances(timestamptz)
  from public, anon, authenticated;
grant execute on function ash_private.save_supplier(jsonb),
  ash_private.record_supplier_opening(uuid, text, numeric, text, uuid),
  ash_private.create_purchase_order(jsonb, uuid), ash_private.close_purchase_order(uuid, boolean),
  ash_private.confirm_purchase(jsonb, uuid), ash_private.pay_purchase_invoice(uuid, jsonb, uuid),
  ash_private.correct_purchase_invoice(uuid, jsonb, text, uuid), ash_private.return_purchase(uuid, jsonb, uuid),
  ash_private.resolve_purchase_claim(uuid, text, text, jsonb, text, uuid),
  ash_private.add_purchase_attachment(text, uuid, text, text, text, integer),
  ash_private.supplier_balances(timestamptz)
  to authenticated;

revoke all on function public.save_supplier(jsonb), public.record_supplier_opening(uuid, text, numeric, text, uuid),
  public.create_purchase_order(jsonb, uuid), public.close_purchase_order(uuid, boolean),
  public.confirm_purchase(jsonb, uuid), public.pay_purchase_invoice(uuid, jsonb, uuid),
  public.correct_purchase_invoice(uuid, jsonb, text, uuid), public.return_purchase(uuid, jsonb, uuid),
  public.resolve_purchase_claim(uuid, text, text, jsonb, text, uuid),
  public.add_purchase_attachment(text, uuid, text, text, text, integer), public.supplier_balances(timestamptz)
  from public, anon, authenticated;
grant execute on function public.save_supplier(jsonb), public.record_supplier_opening(uuid, text, numeric, text, uuid),
  public.create_purchase_order(jsonb, uuid), public.close_purchase_order(uuid, boolean),
  public.confirm_purchase(jsonb, uuid), public.pay_purchase_invoice(uuid, jsonb, uuid),
  public.correct_purchase_invoice(uuid, jsonb, text, uuid), public.return_purchase(uuid, jsonb, uuid),
  public.resolve_purchase_claim(uuid, text, text, jsonb, text, uuid),
  public.add_purchase_attachment(text, uuid, text, text, text, integer), public.supplier_balances(timestamptz)
  to authenticated;
