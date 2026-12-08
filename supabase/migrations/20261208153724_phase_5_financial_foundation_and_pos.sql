-- Phase 5 financial foundation and point of sale: shop and receipt settings,
-- minimal customers, cashier shifts on the one shared drawer, cash count
-- differences for administrator review, sales invoices with company-wide
-- numbering, FIFO cost allocations, mixed payments with cash change, price
-- exceptions below the minimum, invoice revisions and cancellations, and
-- company fund balances derived from movements.
--
-- ASH decisions (8 December 2026):
-- * A sale below the item's minimum price needs the administrator's approval
--   code typed on the cashier screen, unless the cashier holds
--   sales.below_minimum. Every exception is recorded.
-- * Only cashiers open shifts and sell. The administrator oversees, corrects
--   and cancels.
-- * Plain shop receipts, 58 or 80 mm, chosen in settings.
-- * Payments: cash, card, InstaPay, wallet, bank transfer, mixed in one sale.
--   Card money lands in the bank account.
-- * The cashier screen starts on the retail price list.
-- * Opening a shift never adds funds. A counted opening balance that differs
--   from the drawer balance is saved for administrator review.

insert into public.permissions (code, default_roles) values
  ('sales.below_minimum', array['admin'])
on conflict (code) do nothing;

alter table public.inventory_movements drop constraint inventory_movements_kind_check;
alter table public.inventory_movements add constraint inventory_movements_kind_check check (kind in (
  'opening', 'purchase', 'purchase_return', 'purchase_replacement', 'purchase_correction', 'claim_rejected',
  'sale', 'sale_return', 'sale_reversal', 'adjustment', 'damage', 'damage_restore', 'write_off', 'count',
  'custody_issue', 'custody_return'));

-- Settings ----------------------------------------------------------------------

create table public.shop_settings (
  id smallint primary key default 1 check (id = 1),
  shop_name text not null default 'ASH' check (length(btrim(shop_name)) between 1 and 80),
  phone text check (length(btrim(phone)) between 1 and 40),
  address text check (length(btrim(address)) between 1 and 200),
  receipt_width smallint not null default 80 check (receipt_width in (58, 80)),
  receipt_footer text check (length(btrim(receipt_footer)) between 1 and 200),
  updated_at timestamptz not null default now(),
  updated_by uuid references public.employees (id)
);
create index shop_settings_updated_by_idx on public.shop_settings (updated_by);
insert into public.shop_settings (id) values (1);

-- Gapless company-wide document numbers. The row lock serializes numbering.
create table ash_private.counters (
  name text primary key,
  value bigint not null default 0
);
insert into ash_private.counters (name) values ('sales_invoice');
alter table ash_private.counters enable row level security;
revoke all on ash_private.counters from public, anon, authenticated;

-- Customers (Phase 6 adds addresses, history and editing) -------------------------

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 120),
  phone text not null check (phone ~ '^\+?[0-9]{6,15}$'),
  created_at timestamptz not null default now(),
  created_by uuid references public.employees (id)
);
create index customers_phone_idx on public.customers (phone);
create index customers_name_idx on public.customers (lower(name));
create index customers_created_by_idx on public.customers (created_by);

-- Shifts ------------------------------------------------------------------------

create sequence public.cash_shift_seq;
create table public.cash_shifts (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.cash_shift_seq'),
  operation_id uuid not null references public.stock_operations (id),
  cashier_id uuid not null references public.employees (id),
  opened_at timestamptz not null default now(),
  opening_counted numeric(14, 2) not null check (opening_counted >= 0),
  opening_expected numeric(14, 2) not null,
  closed_at timestamptz,
  close_operation_id uuid references public.stock_operations (id),
  closing_counted numeric(14, 2) check (closing_counted >= 0),
  closing_expected numeric(14, 2),
  close_note text check (length(close_note) <= 500),
  check ((closed_at is null) = (close_operation_id is null)),
  check (closed_at is not null or closing_counted is null)
);
create unique index cash_shifts_one_open on public.cash_shifts (cashier_id) where closed_at is null;
create index cash_shifts_cashier_idx on public.cash_shifts (cashier_id, opened_at desc);
create index cash_shifts_operation_idx on public.cash_shifts (operation_id);
create index cash_shifts_close_operation_idx on public.cash_shifts (close_operation_id);

-- A counted drawer that differs from the balance the movements give. The
-- administrator settles it (posts the difference to the drawer) or dismisses it.
create table public.cash_discrepancies (
  id uuid primary key default gen_random_uuid(),
  shift_id uuid not null references public.cash_shifts (id),
  stage text not null check (stage in ('opening', 'closing')),
  expected numeric(14, 2) not null,
  counted numeric(14, 2) not null,
  difference numeric(14, 2) not null check (difference <> 0 and difference = counted - expected),
  status text not null default 'pending' check (status in ('pending', 'settled', 'dismissed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references public.employees (id),
  review_note text check (length(review_note) <= 500),
  check ((status = 'pending') = (reviewed_at is null)),
  unique (shift_id, stage)
);
create index cash_discrepancies_status_idx on public.cash_discrepancies (status, created_at desc);
create index cash_discrepancies_reviewed_by_idx on public.cash_discrepancies (reviewed_by);

alter table public.fund_movements drop constraint fund_movements_kind_check;
alter table public.fund_movements add constraint fund_movements_kind_check check (kind in (
  'supplier_payment', 'supplier_refund', 'owner_deposit', 'sale_payment', 'sale_reversal', 'cash_count_adjustment'));
alter table public.fund_movements add column shift_id uuid references public.cash_shifts (id);
create index fund_movements_shift_idx on public.fund_movements (shift_id);

-- Sales -------------------------------------------------------------------------

create table public.sales_invoices (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique,
  operation_id uuid not null unique references public.stock_operations (id),
  shift_id uuid not null references public.cash_shifts (id),
  cashier_id uuid not null references public.employees (id),
  cashier_name text not null,
  customer_id uuid references public.customers (id),
  customer_name text check (length(btrim(customer_name)) between 1 and 120),
  customer_phone text,
  price_list_id smallint references public.price_lists (id),
  status text not null default 'final' check (status in ('final', 'cancelled')),
  items_total numeric(14, 2) not null default 0 check (items_total >= 0),
  discount numeric(14, 2) not null default 0 check (discount >= 0 and discount <= items_total),
  total numeric(14, 2) not null default 0,
  paid numeric(14, 2) not null default 0,
  cash_tendered numeric(14, 2) not null default 0 check (cash_tendered >= 0),
  change_due numeric(14, 2) not null default 0 check (change_due >= 0 and change_due <= cash_tendered),
  internal_note text check (length(internal_note) <= 500),
  customer_note text check (length(customer_note) <= 300),
  revision integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  updated_by uuid references public.employees (id),
  cancelled_at timestamptz,
  cancelled_by uuid references public.employees (id),
  cancel_reason text check (length(btrim(cancel_reason)) between 1 and 500),
  check (total = items_total - discount),
  check (paid = total),
  check ((status = 'cancelled') = (cancelled_at is not null))
);
create index sales_invoices_cashier_idx on public.sales_invoices (cashier_id, created_at desc);
create index sales_invoices_shift_idx on public.sales_invoices (shift_id);
create index sales_invoices_created_idx on public.sales_invoices (created_at desc);
create index sales_invoices_customer_idx on public.sales_invoices (customer_id);
create index sales_invoices_price_list_idx on public.sales_invoices (price_list_id);
create index sales_invoices_updated_by_idx on public.sales_invoices (updated_by);
create index sales_invoices_cancelled_by_idx on public.sales_invoices (cancelled_by);

-- Lines are kept per revision; the invoice's current revision is the live one.
-- Prices are per the entered unit. discount_share is the line's part of the
-- invoice discount; final_amount is what the customer pays for the line.
create table public.sales_invoice_lines (
  id bigint generated always as identity primary key,
  invoice_id uuid not null references public.sales_invoices (id),
  revision integer not null,
  line_no smallint not null,
  kind text not null check (kind in ('product', 'service')),
  product_id uuid references public.products (id),
  unit_id smallint references public.units (id),
  description text not null check (length(btrim(description)) between 1 and 160),
  sku text,
  unit_name text,
  quantity numeric(14, 2) not null check (quantity > 0),
  quantity_base numeric(14, 2) check (quantity_base > 0),
  list_price numeric(12, 2) check (list_price >= 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  line_discount numeric(14, 2) not null default 0 check (line_discount >= 0),
  net_amount numeric(14, 2) not null check (net_amount >= 0),
  discount_share numeric(14, 2) not null default 0 check (discount_share >= 0),
  final_amount numeric(14, 2) not null check (final_amount >= 0 and final_amount = net_amount - discount_share),
  min_amount numeric(14, 2) check (min_amount >= 0),
  below_minimum boolean not null default false,
  serials text[] not null default '{}',
  unique (invoice_id, revision, line_no),
  check ((kind = 'product') = (product_id is not null and unit_id is not null and quantity_base is not null))
);
create index sales_invoice_lines_product_idx on public.sales_invoice_lines (product_id);
create index sales_invoice_lines_unit_idx on public.sales_invoice_lines (unit_id);

-- The FIFO lots (and costs) each product line took. Costs are restricted.
create table public.sales_line_costs (
  id bigint generated always as identity primary key,
  line_id bigint not null references public.sales_invoice_lines (id),
  lot_id uuid not null references public.stock_lots (id),
  quantity numeric(14, 2) not null check (quantity > 0),
  unit_cost numeric(14, 4) not null check (unit_cost >= 0)
);
create index sales_line_costs_line_idx on public.sales_line_costs (line_id);
create index sales_line_costs_lot_idx on public.sales_line_costs (lot_id);

-- account: where the money lands (card payments land in the bank account).
-- amount is what the payment covers; tendered is the cash handed over.
create table public.sales_payments (
  id bigint generated always as identity primary key,
  invoice_id uuid not null references public.sales_invoices (id),
  revision integer not null,
  operation_id uuid not null references public.stock_operations (id),
  method text not null check (method in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer')),
  account text not null check (account in ('cash', 'bank_transfer', 'instapay', 'wallet')),
  amount numeric(14, 2) not null check (amount > 0),
  tendered numeric(14, 2) check (tendered >= amount),
  reference text check (length(btrim(reference)) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (invoice_id, revision, method),
  check ((method = 'cash') = (tendered is not null))
);
create index sales_payments_operation_idx on public.sales_payments (operation_id);

-- Every line sold below its minimum: the original list price, the final line
-- amount, the minimum, who sold it and who approved it.
create table public.sales_price_exceptions (
  id bigint generated always as identity primary key,
  invoice_id uuid not null references public.sales_invoices (id),
  revision integer not null,
  line_no smallint not null,
  product_id uuid not null references public.products (id),
  quantity numeric(14, 2) not null,
  list_price numeric(12, 2),
  unit_price numeric(12, 2) not null,
  final_amount numeric(14, 2) not null,
  min_amount numeric(14, 2) not null,
  employee_id uuid not null references public.employees (id),
  approved_by uuid not null references public.employees (id),
  approval text not null check (approval in ('permission', 'admin_code')),
  occurred_at timestamptz not null default now()
);
create index sales_price_exceptions_invoice_idx on public.sales_price_exceptions (invoice_id);
create index sales_price_exceptions_product_idx on public.sales_price_exceptions (product_id);
create index sales_price_exceptions_employee_idx on public.sales_price_exceptions (employee_id);
create index sales_price_exceptions_approver_idx on public.sales_price_exceptions (approved_by);
create index sales_price_exceptions_time_idx on public.sales_price_exceptions (occurred_at desc);

create table public.sales_invoice_revisions (
  id bigint generated always as identity primary key,
  invoice_id uuid not null references public.sales_invoices (id),
  revision integer not null,
  action text not null check (action in ('edit', 'cancel')),
  operation_id uuid not null references public.stock_operations (id),
  reason text check (length(btrim(reason)) between 1 and 500),
  before jsonb not null,
  after jsonb not null,
  changed_by uuid references public.employees (id),
  changed_at timestamptz not null default now(),
  check (action = 'edit' or reason is not null)
);
create index sales_invoice_revisions_invoice_idx on public.sales_invoice_revisions (invoice_id, id);
create index sales_invoice_revisions_operation_idx on public.sales_invoice_revisions (operation_id);
create index sales_invoice_revisions_actor_idx on public.sales_invoice_revisions (changed_by);

-- Below-minimum approval by administrator code -------------------------------------

create table ash_private.price_approval_codes (
  admin_id uuid primary key references public.employees (id),
  code_hash text not null,
  updated_at timestamptz not null default now()
);
-- One approval covers one checkout by the cashier who asked, for ten minutes.
create table ash_private.price_approvals (
  id uuid primary key default gen_random_uuid(),
  requested_by uuid not null references public.employees (id),
  approved_by uuid not null references public.employees (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  invoice_id uuid references public.sales_invoices (id)
);
create index price_approvals_requested_idx on ash_private.price_approvals (requested_by);
create index price_approvals_approved_idx on ash_private.price_approvals (approved_by);
create index price_approvals_invoice_idx on ash_private.price_approvals (invoice_id);
create table ash_private.price_approval_attempts (
  id bigint generated always as identity primary key,
  employee_id uuid not null references public.employees (id),
  succeeded boolean not null,
  attempted_at timestamptz not null default now()
);
create index price_approval_attempts_employee_idx on ash_private.price_approval_attempts (employee_id, attempted_at desc);
alter table ash_private.price_approval_codes enable row level security;
alter table ash_private.price_approvals enable row level security;
alter table ash_private.price_approval_attempts enable row level security;
revoke all on ash_private.price_approval_codes, ash_private.price_approvals, ash_private.price_approval_attempts
  from public, anon, authenticated;

-- Helpers -----------------------------------------------------------------------

create function ash_private.drawer_balance()
returns numeric language sql stable security definer set search_path = ''
as $$ select coalesce(sum(amount), 0) from public.fund_movements where account = 'cash'; $$;

create function ash_private.payment_account(pay_method text)
returns text language sql immutable set search_path = ''
as $$ select case pay_method when 'card' then 'bank_transfer' else pay_method end; $$;

-- Splits a money total over weights in whole piastres; the last share takes the rest.
create function ash_private.split_money(total numeric, weights numeric[])
returns numeric[] language plpgsql immutable set search_path = ''
as $$
declare
  result numeric[] := '{}';
  weight_sum numeric := 0;
  assigned numeric := 0;
  idx integer;
  share numeric;
  n integer := coalesce(cardinality(weights), 0);
begin
  if n = 0 then return result; end if;
  select coalesce(sum(w), 0) into weight_sum from unnest(weights) as w;
  for idx in 1..n loop
    if idx = n then
      share := total - assigned;
    elsif weight_sum = 0 then
      share := 0;
    else
      share := round(total * weights[idx] / weight_sum, 2);
    end if;
    assigned := assigned + share;
    result := result || share;
  end loop;
  return result;
end;
$$;

create function ash_private.open_shift_id(target_employee uuid)
returns uuid language sql stable security definer set search_path = ''
as $$ select id from public.cash_shifts where cashier_id = target_employee and closed_at is null; $$;

-- The invoice as it stands, for revision history.
create function ash_private.sale_snapshot(target uuid)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select to_jsonb(invoice)
    || jsonb_build_object('lines', (select coalesce(jsonb_agg(to_jsonb(line) - 'id' order by line.line_no), '[]')
        from public.sales_invoice_lines as line where line.invoice_id = invoice.id and line.revision = invoice.revision))
    || jsonb_build_object('payments', (select coalesce(jsonb_agg(to_jsonb(payment) - 'id' order by payment.method), '[]')
        from public.sales_payments as payment where payment.invoice_id = invoice.id and payment.revision = invoice.revision))
  from public.sales_invoices as invoice where invoice.id = target;
$$;

-- Settings ----------------------------------------------------------------------

create function ash_private.save_shop_settings(payload jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not ash_private.is_admin() then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  if jsonb_typeof(payload) is distinct from 'object' or ash_private.clean_text(payload ->> 'shop_name') is null
    or coalesce(payload ->> 'receipt_width', '') not in ('58', '80') then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  update public.shop_settings set
    shop_name = ash_private.clean_text(payload ->> 'shop_name'),
    phone = ash_private.clean_text(payload ->> 'phone'),
    address = ash_private.clean_text(payload ->> 'address'),
    receipt_width = (payload ->> 'receipt_width')::smallint,
    receipt_footer = ash_private.clean_text(payload ->> 'receipt_footer'),
    updated_at = now(), updated_by = auth.uid()
  where id = 1;
exception when check_violation then
  raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

create function ash_private.set_price_approval_code(code text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not ash_private.is_admin() then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  if code is null or code !~ '^[0-9]{4,8}$' then raise exception 'ASH:invalid_code' using errcode = 'P0001'; end if;
  insert into ash_private.price_approval_codes (admin_id, code_hash)
  values (auth.uid(), extensions.crypt(code, extensions.gen_salt('bf', 8)))
  on conflict (admin_id) do update set code_hash = excluded.code_hash, updated_at = now();
end;
$$;

create function ash_private.has_price_approval_code()
returns boolean language sql stable security definer set search_path = ''
as $$
  select ash_private.is_active() and exists (select from ash_private.price_approval_codes as code
    join public.employees as admin on admin.id = code.admin_id and admin.role = 'admin' and admin.active);
$$;

-- The cashier's screen sends the code the administrator typed. Five wrong
-- codes in fifteen minutes lock that cashier out of approvals for a while.
-- Returns the approval id, or null for a wrong code.
create function ash_private.request_price_approval(code text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  admin_code ash_private.price_approval_codes;
  matched boolean;
  approval uuid;
begin
  perform ash_private.require_permission('sales.checkout');
  if (select count(*) from ash_private.price_approval_attempts
      where employee_id = auth.uid() and not succeeded and attempted_at > now() - interval '15 minutes') >= 5 then
    raise exception 'ASH:approval_locked' using errcode = 'P0001';
  end if;
  select code_row.* into admin_code from ash_private.price_approval_codes as code_row
    join public.employees as admin on admin.id = code_row.admin_id and admin.role = 'admin' and admin.active;
  if not found then raise exception 'ASH:approval_code_missing' using errcode = 'P0001'; end if;
  matched := code is not null and code ~ '^[0-9]{4,8}$'
    and admin_code.code_hash = extensions.crypt(code, admin_code.code_hash);
  insert into ash_private.price_approval_attempts (employee_id, succeeded) values (auth.uid(), matched);
  if not matched then return null; end if;
  insert into ash_private.price_approvals (requested_by, approved_by, expires_at)
  values (auth.uid(), admin_code.admin_id, now() + interval '10 minutes')
  returning id into approval;
  return approval;
end;
$$;

-- Customers ---------------------------------------------------------------------

create function ash_private.save_customer(payload jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  new_phone text := nullif(regexp_replace(coalesce(payload ->> 'phone', ''), '[\s-]', '', 'g'), '');
  saved uuid;
begin
  if not (ash_private.has_permission('customers.manage') or ash_private.has_permission('sales.checkout')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(payload) is distinct from 'object' or ash_private.clean_text(payload ->> 'name') is null then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  if new_phone is null or new_phone !~ '^\+?[0-9]{6,15}$' then
    raise exception 'ASH:invalid_phone' using errcode = 'P0001';
  end if;
  insert into public.customers (name, phone, created_by)
  values (ash_private.clean_text(payload ->> 'name'), new_phone, auth.uid())
  returning id into saved;
  return saved;
exception when check_violation then
  raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- Shifts ------------------------------------------------------------------------

-- The cashier counts the shared drawer. The count never adds funds; a
-- difference from the movements' balance waits for administrator review.
create function ash_private.open_shift(counted numeric, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  expected numeric;
  saved uuid;
begin
  perform ash_private.require_permission('shifts.manage_own');
  if counted is null or counted < 0 or counted <> round(counted, 2) or counted > 999999999 then
    raise exception 'ASH:invalid_amount' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('shift_open', key,
    jsonb_build_object('counted', counted));
  if replay then return (select id from public.cash_shifts where operation_id = operation); end if;
  if ash_private.open_shift_id(auth.uid()) is not null then
    raise exception 'ASH:shift_already_open' using errcode = 'P0001';
  end if;
  expected := ash_private.drawer_balance();
  insert into public.cash_shifts (operation_id, cashier_id, opening_counted, opening_expected)
  values (operation, auth.uid(), counted, expected)
  returning id into saved;
  if counted <> expected then
    insert into public.cash_discrepancies (shift_id, stage, expected, counted, difference)
    values (saved, 'opening', expected, counted, counted - expected);
  end if;
  return saved;
exception when unique_violation then
  raise exception 'ASH:shift_already_open' using errcode = 'P0001';
end;
$$;

-- One tap. Counting at close is optional; a counted difference is saved for review.
create function ash_private.close_shift(counted numeric, note text, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  shift public.cash_shifts;
  expected numeric;
begin
  perform ash_private.require_permission('shifts.manage_own');
  if counted is not null and (counted < 0 or counted <> round(counted, 2) or counted > 999999999) then
    raise exception 'ASH:invalid_amount' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('shift_close', key,
    jsonb_build_object('counted', counted, 'note', note));
  if replay then return (select id from public.cash_shifts where close_operation_id = operation); end if;
  select * into shift from public.cash_shifts where cashier_id = auth.uid() and closed_at is null for update;
  if not found then raise exception 'ASH:no_open_shift' using errcode = 'P0001'; end if;
  expected := ash_private.drawer_balance();
  update public.cash_shifts set closed_at = now(), close_operation_id = operation, closing_counted = counted,
    closing_expected = expected, close_note = ash_private.clean_note(note)
  where id = shift.id;
  if counted is not null and counted <> expected then
    insert into public.cash_discrepancies (shift_id, stage, expected, counted, difference)
    values (shift.id, 'closing', expected, counted, counted - expected);
  end if;
  return shift.id;
end;
$$;

-- settle posts the difference to the drawer; dismiss keeps the balance and
-- needs a note explaining why.
create function ash_private.review_cash_discrepancy(target uuid, decision text, note text, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  entry public.cash_discrepancies;
begin
  perform ash_private.require_permission('finance.manage');
  if decision not in ('settle', 'dismiss') then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if decision = 'dismiss' and ash_private.clean_note(note) is null then
    raise exception 'ASH:note_required' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('cash_review', key,
    jsonb_build_object('discrepancy', target, 'decision', decision, 'note', note));
  if replay then return; end if;
  select * into entry from public.cash_discrepancies where id = target for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if entry.status <> 'pending' then raise exception 'ASH:already_reviewed' using errcode = 'P0001'; end if;
  if decision = 'settle' then
    insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id,
      note, shift_id)
    values (operation, 'cash', 'cash_count_adjustment', entry.difference, 'cash_discrepancy', entry.id, auth.uid(),
      coalesce(ash_private.clean_note(note), 'تسوية فرق عد الدرج'), entry.shift_id);
  end if;
  update public.cash_discrepancies set status = case decision when 'settle' then 'settled' else 'dismissed' end,
    reviewed_at = now(), reviewed_by = auth.uid(), review_note = ash_private.clean_note(note)
  where id = entry.id;
end;
$$;

-- Sales -------------------------------------------------------------------------

-- Locks every product a sale touches, in id order so two carts never deadlock.
create function ash_private.lock_sale_products(product_ids uuid[])
returns void language plpgsql security definer set search_path = ''
as $$
declare target uuid;
begin
  for target in select distinct unnest(product_ids) as pid order by pid loop
    perform ash_private.lock_product(target);
  end loop;
end;
$$;

create function ash_private.payload_products(payload jsonb)
returns uuid[] language sql immutable set search_path = ''
as $$
  select coalesce(array_agg((entry ->> 'product_id')::uuid), '{}')
  from jsonb_array_elements(case when jsonb_typeof(payload -> 'lines') = 'array' then payload -> 'lines' else '[]' end) as entry
  where nullif(entry ->> 'product_id', '') is not null;
$$;

-- Puts the stock and money of the invoice's current revision back: stock to
-- the exact lots it left, money out of the accounts it entered. The caller
-- holds the invoice and product locks.
create function ash_private.reverse_sale(operation uuid, invoice public.sales_invoices, actor_shift uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  allocation record;
  payment public.sales_payments;
begin
  for allocation in
    select cost.lot_id, cost.quantity, cost.unit_cost, line.product_id
    from public.sales_line_costs as cost
    join public.sales_invoice_lines as line on line.id = cost.line_id
    where line.invoice_id = invoice.id and line.revision = invoice.revision
    order by cost.id
  loop
    update public.stock_lots set quantity_available = quantity_available + allocation.quantity
      where id = allocation.lot_id;
    insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity, unit_cost,
      document_type, document_id, actor_id)
    values (operation, allocation.product_id, allocation.lot_id, 'sale_reversal', 'available', allocation.quantity,
      allocation.unit_cost, 'sales_invoice', invoice.id, auth.uid());
  end loop;
  for payment in select * from public.sales_payments where invoice_id = invoice.id and revision = invoice.revision loop
    insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id,
      note, shift_id)
    values (operation, payment.account, 'sale_reversal', -payment.amount, 'sales_invoice', invoice.id, auth.uid(),
      'عكس فاتورة ' || invoice.number, actor_shift);
  end loop;
end;
$$;

-- Posts the cart in payload as the invoice's current revision: lines with
-- price and minimum checks, FIFO stock out with costs, payments and funds.
-- payload: {price_list_id, customer_id, internal_note, customer_note, discount,
--   approval_id, lines: [{product_id, unit_id, quantity, unit_price, line_discount, serials}
--                       | {kind: 'service', description, quantity, unit_price, line_discount}],
--   payments: [{method, amount, reference}]}
-- The caller holds the invoice row and the product locks.
create function ash_private.post_sale(operation uuid, invoice public.sales_invoices, payload jsonb, actor_shift uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  list_id smallint := nullif(payload ->> 'price_list_id', '')::smallint;
  entry jsonb;
  item public.products;
  idx integer := 0;
  line_count integer;
  kinds text[] := '{}';
  product_ids uuid[] := '{}';
  units smallint[] := '{}';
  quantities numeric[] := '{}';
  bases numeric[] := '{}';
  list_prices numeric[] := '{}';
  prices numeric[] := '{}';
  line_discounts numeric[] := '{}';
  nets numeric[] := '{}';
  mins numeric[] := '{}';
  descriptions text[] := '{}';
  skus text[] := '{}';
  unit_names text[] := '{}';
  shares numeric[];
  v_unit smallint;
  v_factor numeric;
  v_list numeric;
  v_price numeric;
  v_discount numeric;
  v_quantity numeric;
  v_net numeric;
  v_final numeric;
  items_sum numeric := 0;
  invoice_discount numeric := ash_private.money(payload ->> 'discount');
  v_total numeric;
  approval ash_private.price_approvals;
  approval_checked boolean := false;
  approver uuid;
  approval_mode text;
  saved_line bigint;
  portion record;
  pay jsonb;
  pay_method text;
  pay_amount numeric;
  methods text[] := '{}';
  v_cash_tendered numeric := 0;
  other_total numeric := 0;
  v_change numeric;
  cash_applied numeric;
  customer public.customers;
  serial_list text[];
begin
  if jsonb_typeof(payload) is distinct from 'object' or jsonb_typeof(payload -> 'lines') is distinct from 'array'
    or jsonb_array_length(payload -> 'lines') = 0 then
    raise exception 'ASH:lines_required' using errcode = 'P0001';
  end if;
  line_count := jsonb_array_length(payload -> 'lines');
  if line_count > 200 then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if list_id is null or not exists (select from public.price_lists where id = list_id and active) then
    raise exception 'ASH:price_list_required' using errcode = 'P0001';
  end if;

  -- First pass: resolve each line's product, unit, prices and amounts.
  for entry in select * from jsonb_array_elements(payload -> 'lines') loop
    idx := idx + 1;
    if jsonb_typeof(entry) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
    v_quantity := (entry ->> 'quantity')::numeric;
    if v_quantity is null or v_quantity <= 0 or v_quantity <> round(v_quantity, 2) or v_quantity > 999999 then
      raise exception 'ASH:invalid_quantity' using errcode = 'P0001', detail = 'line ' || idx;
    end if;
    v_discount := ash_private.money(entry ->> 'line_discount');
    if coalesce(entry ->> 'kind', 'product') = 'service' then
      if nullif(entry ->> 'product_id', '') is not null or ash_private.clean_text(entry ->> 'description') is null
        or length(ash_private.clean_text(entry ->> 'description')) > 160 then
        raise exception 'ASH:invalid' using errcode = 'P0001', detail = 'line ' || idx;
      end if;
      v_price := ash_private.money(entry ->> 'unit_price');
      kinds := kinds || 'service'::text;
      product_ids := product_ids || null::uuid;
      units := units || null::smallint;
      bases := bases || null::numeric;
      list_prices := list_prices || null::numeric;
      mins := mins || null::numeric;
      descriptions := descriptions || ash_private.clean_text(entry ->> 'description');
      skus := skus || null::text;
      unit_names := unit_names || null::text;
    else
      select * into item from public.products where id = nullif(entry ->> 'product_id', '')::uuid;
      if not found then raise exception 'ASH:not_found' using errcode = 'P0001', detail = 'line ' || idx; end if;
      if not item.active then raise exception 'ASH:product_inactive' using errcode = 'P0001', detail = 'line ' || idx; end if;
      v_unit := coalesce(nullif(entry ->> 'unit_id', '')::smallint, item.base_unit_id);
      select factor into v_factor from public.product_units where product_id = item.id and unit_id = v_unit;
      if v_factor is null then raise exception 'ASH:invalid_unit' using errcode = 'P0001', detail = 'line ' || idx; end if;
      select round(price * v_factor, 2) into v_list from public.product_prices
        where product_id = item.id and price_list_id = list_id;
      v_price := case when nullif(entry ->> 'unit_price', '') is null then v_list
        else ash_private.money(entry ->> 'unit_price') end;
      if v_price is null then raise exception 'ASH:price_required' using errcode = 'P0001', detail = 'line ' || idx; end if;
      kinds := kinds || 'product'::text;
      product_ids := product_ids || item.id;
      units := units || v_unit;
      bases := bases || ash_private.base_quantity(item, v_unit, v_quantity);
      list_prices := list_prices || v_list;
      mins := mins || case when item.min_price is null then null::numeric
        else round(item.min_price * bases[idx], 2) end;
      descriptions := descriptions || (item.name || coalesce(' ' || item.variant_label, ''));
      skus := skus || item.sku;
      unit_names := unit_names || (select name from public.units where id = v_unit);
    end if;
    v_net := round(v_quantity * v_price, 2) - v_discount;
    if v_net < 0 then raise exception 'ASH:discount_exceeds_amount' using errcode = 'P0001', detail = 'line ' || idx; end if;
    quantities := quantities || v_quantity;
    prices := prices || v_price;
    line_discounts := line_discounts || v_discount;
    nets := nets || v_net;
    items_sum := items_sum + v_net;
  end loop;
  if invoice_discount > items_sum then raise exception 'ASH:discount_exceeds_amount' using errcode = 'P0001'; end if;
  shares := ash_private.split_money(invoice_discount, nets);
  v_total := items_sum - invoice_discount;

  -- Second pass: minimum checks, lines, stock and costs.
  for idx in 1..line_count loop
    entry := payload -> 'lines' -> (idx - 1);
    v_final := nets[idx] - shares[idx];
    approver := null;
    approval_mode := null;
    if mins[idx] is not null and v_final < mins[idx] then
      if ash_private.has_permission('sales.below_minimum') then
        approver := auth.uid();
        approval_mode := 'permission';
      else
        if not approval_checked then
          select * into approval from ash_private.price_approvals
            where id = nullif(payload ->> 'approval_id', '')::uuid and requested_by = auth.uid()
              and used_at is null and expires_at > now()
            for update;
          approval_checked := true;
        end if;
        if approval.id is null then
          raise exception 'ASH:below_minimum' using errcode = 'P0001', detail = 'line ' || idx;
        end if;
        approver := approval.approved_by;
        approval_mode := 'admin_code';
      end if;
    end if;
    serial_list := array(select jsonb_array_elements_text(coalesce(entry -> 'serials', '[]'::jsonb)));
    insert into public.sales_invoice_lines (invoice_id, revision, line_no, kind, product_id, unit_id, description, sku,
      unit_name, quantity, quantity_base, list_price, unit_price, line_discount, net_amount, discount_share,
      final_amount, min_amount, below_minimum, serials)
    values (invoice.id, invoice.revision, idx, kinds[idx], product_ids[idx], units[idx], descriptions[idx], skus[idx],
      unit_names[idx], quantities[idx], bases[idx], list_prices[idx], prices[idx], line_discounts[idx], nets[idx],
      shares[idx], v_final, mins[idx], approver is not null,
      case when kinds[idx] = 'product' then ash_private.clean_serials(serial_list) else '{}' end)
    returning id into saved_line;
    if kinds[idx] = 'product' then
      select * into item from public.products where id = product_ids[idx];
      for portion in select * from ash_private.take_stock(operation, item, bases[idx], 'sale', 'available', null,
          serial_list, null, null, null, 'sales_invoice', invoice.id) loop
        insert into public.sales_line_costs (line_id, lot_id, quantity, unit_cost)
        values (saved_line, portion.lot_id, portion.quantity, portion.unit_cost);
      end loop;
      if approver is not null then
        insert into public.sales_price_exceptions (invoice_id, revision, line_no, product_id, quantity, list_price,
          unit_price, final_amount, min_amount, employee_id, approved_by, approval)
        values (invoice.id, invoice.revision, idx, product_ids[idx], quantities[idx], list_prices[idx], prices[idx],
          v_final, mins[idx], auth.uid(), approver, approval_mode);
      end if;
    end if;
  end loop;
  if approval.id is not null then
    update ash_private.price_approvals set used_at = now(), invoice_id = invoice.id where id = approval.id;
  end if;

  -- Payments: the sale is paid in full; only cash can exceed and give change.
  if jsonb_typeof(coalesce(payload -> 'payments', '[]'::jsonb)) <> 'array' then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  for pay in select * from jsonb_array_elements(coalesce(payload -> 'payments', '[]'::jsonb)) loop
    pay_method := pay ->> 'method';
    pay_amount := ash_private.money(pay ->> 'amount');
    if pay_method is null or pay_method not in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer')
      or pay_method = any (methods) then
      raise exception 'ASH:invalid_payment' using errcode = 'P0001';
    end if;
    if pay_amount = 0 then continue; end if;
    methods := methods || pay_method;
    if pay_method = 'cash' then v_cash_tendered := pay_amount; else other_total := other_total + pay_amount; end if;
  end loop;
  if other_total > v_total then raise exception 'ASH:overpaid' using errcode = 'P0001'; end if;
  if v_cash_tendered + other_total < v_total then raise exception 'ASH:not_fully_paid' using errcode = 'P0001'; end if;
  v_change := v_cash_tendered + other_total - v_total;
  cash_applied := v_cash_tendered - v_change;
  if v_cash_tendered > 0 and cash_applied = 0 then raise exception 'ASH:overpaid' using errcode = 'P0001'; end if;
  for pay in select * from jsonb_array_elements(coalesce(payload -> 'payments', '[]'::jsonb)) loop
    pay_method := pay ->> 'method';
    pay_amount := case when pay_method = 'cash' then cash_applied else ash_private.money(pay ->> 'amount') end;
    if pay_amount = 0 then continue; end if;
    insert into public.sales_payments (invoice_id, revision, operation_id, method, account, amount, tendered, reference)
    values (invoice.id, invoice.revision, operation, pay_method, ash_private.payment_account(pay_method), pay_amount,
      case when pay_method = 'cash' then v_cash_tendered end, ash_private.clean_text(pay ->> 'reference'));
    insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id,
      note, shift_id)
    values (operation, ash_private.payment_account(pay_method), 'sale_payment', pay_amount, 'sales_invoice', invoice.id,
      auth.uid(), 'فاتورة ' || invoice.number, actor_shift);
  end loop;

  if nullif(payload ->> 'customer_id', '') is not null then
    select * into customer from public.customers where id = (payload ->> 'customer_id')::uuid;
    if not found then raise exception 'ASH:customer_not_found' using errcode = 'P0001'; end if;
  end if;
  update public.sales_invoices set price_list_id = list_id, customer_id = customer.id, customer_name = customer.name,
    customer_phone = customer.phone, items_total = items_sum, discount = invoice_discount, total = v_total,
    paid = v_total, cash_tendered = v_cash_tendered, change_due = v_change,
    internal_note = ash_private.clean_note(payload ->> 'internal_note'),
    customer_note = ash_private.clean_note(payload ->> 'customer_note')
  where id = invoice.id;
exception
  when check_violation then raise exception 'ASH:invalid' using errcode = 'P0001';
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- Finalizes a counter sale in one transaction. A retry with the same key
-- returns the same invoice.
create function ash_private.checkout_sale(payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  shift public.cash_shifts;
  invoice public.sales_invoices;
  next_number bigint;
begin
  perform ash_private.require_permission('sales.checkout');
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('sale', key, payload);
  if replay then return (select id from public.sales_invoices where operation_id = operation); end if;
  select * into shift from public.cash_shifts where cashier_id = auth.uid() and closed_at is null for update;
  if not found then raise exception 'ASH:no_open_shift' using errcode = 'P0001'; end if;
  perform ash_private.lock_sale_products(ash_private.payload_products(payload));
  update ash_private.counters set value = value + 1 where name = 'sales_invoice' returning value into next_number;
  insert into public.sales_invoices (number, operation_id, shift_id, cashier_id, cashier_name)
  values (next_number, operation, shift.id, auth.uid(),
    (select display_name from public.employees where id = auth.uid()))
  returning * into invoice;
  perform ash_private.post_sale(operation, invoice, payload, shift.id);
  return invoice.id;
end;
$$;

-- A cashier may change or cancel their own invoices from the shift that is
-- still open. Others need sales.correct_history. Returns the actor's open shift.
create function ash_private.authorize_sale_correction(invoice public.sales_invoices)
returns uuid language plpgsql stable security definer set search_path = ''
as $$
declare actor_shift uuid := ash_private.open_shift_id(auth.uid());
begin
  if invoice.status = 'cancelled' then raise exception 'ASH:invoice_cancelled' using errcode = 'P0001'; end if;
  if ash_private.has_permission('sales.correct_history') then return actor_shift; end if;
  if invoice.cashier_id = auth.uid() and ash_private.has_permission('sales.correct_own_shift') then
    if actor_shift is distinct from invoice.shift_id then
      raise exception 'ASH:invoice_locked' using errcode = 'P0001';
    end if;
    return actor_shift;
  end if;
  raise exception 'ASH:forbidden' using errcode = '42501';
end;
$$;

-- Replaces the invoice's lines and payments with a new cart. The old revision
-- stays readable; the number and the original sale time do not change.
create function ash_private.revise_sale(target_invoice uuid, payload jsonb, reason text, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  invoice public.sales_invoices;
  actor_shift uuid;
  before_state jsonb;
begin
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('sale_revision', key,
    jsonb_build_object('invoice', target_invoice, 'payload', payload, 'reason', reason));
  if replay then return target_invoice; end if;
  select * into invoice from public.sales_invoices where id = target_invoice for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  actor_shift := ash_private.authorize_sale_correction(invoice);
  perform ash_private.lock_sale_products(ash_private.payload_products(payload) || array(
    select product_id from public.sales_invoice_lines
    where invoice_id = invoice.id and revision = invoice.revision and product_id is not null));
  before_state := ash_private.sale_snapshot(invoice.id);
  perform ash_private.reverse_sale(operation, invoice, actor_shift);
  update public.sales_invoices set revision = revision + 1, updated_at = now(), updated_by = auth.uid()
    where id = invoice.id returning * into invoice;
  perform ash_private.post_sale(operation, invoice, payload, actor_shift);
  insert into public.sales_invoice_revisions (invoice_id, revision, action, operation_id, reason, before, after,
    changed_by)
  values (invoice.id, invoice.revision, 'edit', operation, ash_private.clean_note(reason), before_state,
    ash_private.sale_snapshot(invoice.id), auth.uid());
  return invoice.id;
end;
$$;

-- Cancels a whole invoice: stock back to its lots, money back out of the
-- accounts it entered. The invoice is never deleted.
create function ash_private.cancel_sale(target_invoice uuid, reason text, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  invoice public.sales_invoices;
  actor_shift uuid;
  before_state jsonb;
begin
  if ash_private.clean_note(reason) is null then raise exception 'ASH:reason_required' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('sale_cancel', key,
    jsonb_build_object('invoice', target_invoice, 'reason', reason));
  if replay then return target_invoice; end if;
  select * into invoice from public.sales_invoices where id = target_invoice for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  actor_shift := ash_private.authorize_sale_correction(invoice);
  perform ash_private.lock_sale_products(array(
    select product_id from public.sales_invoice_lines
    where invoice_id = invoice.id and revision = invoice.revision and product_id is not null));
  before_state := ash_private.sale_snapshot(invoice.id);
  perform ash_private.reverse_sale(operation, invoice, actor_shift);
  update public.sales_invoices set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(),
    cancel_reason = ash_private.clean_note(reason)
  where id = invoice.id;
  insert into public.sales_invoice_revisions (invoice_id, revision, action, operation_id, reason, before, after,
    changed_by)
  values (invoice.id, invoice.revision, 'cancel', operation, ash_private.clean_note(reason), before_state,
    ash_private.sale_snapshot(invoice.id), auth.uid());
  return invoice.id;
end;
$$;

-- Reads -------------------------------------------------------------------------

-- Product lookup for the cashier screen: an exact barcode or code first, then
-- names. Prices per base unit for every list, available stock and the minimum.
create function ash_private.pos_find_products(search text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  term text := ash_private.clean_text(search);
  pattern text;
  result jsonb;
begin
  if not (ash_private.has_permission('sales.checkout') or ash_private.has_permission('sales.correct_own_shift')
      or ash_private.has_permission('sales.correct_history')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if term is null or length(term) > 80 then return '[]'::jsonb; end if;
  pattern := '%' || replace(replace(replace(term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with exact as (
    select code.product_id, code.unit_id from public.barcodes as code where code.active and code.value = term
  ), hits as (
    select item.id, exact.unit_id as scanned_unit, 0 as rank
      from public.products as item join exact on exact.product_id = item.id where item.active
    union all
    select item.id, null::smallint, 1 from public.products as item
      where item.active and upper(item.sku) = upper(term)
    union all
    select item.id, null::smallint, 2 from public.products as item
      where item.active and not exists (select from exact)
        and (item.name ilike pattern or item.sku ilike pattern or item.variant_label ilike pattern)
  ), picked as (
    select distinct on (hits.id) hits.id, hits.scanned_unit, hits.rank from hits order by hits.id, hits.rank
  ), ranked as (
    select picked.*, item.name from picked join public.products as item on item.id = picked.id
    order by picked.rank, item.name limit 20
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
      'available', ash_private.available_quantity(item.id),
      'units', (select jsonb_agg(jsonb_build_object('unit_id', pu.unit_id, 'name', unit.name, 'factor', pu.factor,
          'fractional', unit.fractional) order by pu.factor)
        from public.product_units as pu join public.units as unit on unit.id = pu.unit_id where pu.product_id = item.id),
      'prices', (select coalesce(jsonb_object_agg(price.price_list_id::text, price.price), '{}'::jsonb)
        from public.product_prices as price where price.product_id = item.id)
    ) order by ranked.rank, ranked.name), '[]'::jsonb)
  into result
  from ranked join public.products as item on item.id = ranked.id;
  return result;
end;
$$;

create function ash_private.fund_balances()
returns table (account text, balance numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform ash_private.require_permission('finance.manage');
  return query
    select accounts.account, coalesce(sum(movement.amount), 0)::numeric
    from (values ('cash'), ('bank_transfer'), ('instapay'), ('wallet')) as accounts (account)
    left join public.fund_movements as movement on movement.account = accounts.account
    group by accounts.account;
end;
$$;

-- Row-level security ----------------------------------------------------------

alter table public.shop_settings enable row level security;
alter table public.customers enable row level security;
alter table public.cash_shifts enable row level security;
alter table public.cash_discrepancies enable row level security;
alter table public.sales_invoices enable row level security;
alter table public.sales_invoice_lines enable row level security;
alter table public.sales_line_costs enable row level security;
alter table public.sales_payments enable row level security;
alter table public.sales_price_exceptions enable row level security;
alter table public.sales_invoice_revisions enable row level security;

create policy shop_settings_read on public.shop_settings for select to authenticated
  using ((select ash_private.is_active()));
create policy customer_read on public.customers for select to authenticated
  using ((select ash_private.has_permission('customers.manage')) or (select ash_private.has_permission('sales.checkout'))
    or (select ash_private.has_permission('sales.read_others')));
create policy cash_shift_read on public.cash_shifts for select to authenticated
  using (cashier_id = (select auth.uid()) or (select ash_private.has_permission('finance.manage'))
    or (select ash_private.has_permission('sales.read_others')));
create policy cash_discrepancy_read on public.cash_discrepancies for select to authenticated
  using ((select ash_private.has_permission('finance.manage')));
create policy sales_invoice_read on public.sales_invoices for select to authenticated
  using (ash_private.can_read_sales_invoice(cashier_id));
create policy sales_line_read on public.sales_invoice_lines for select to authenticated
  using (exists (select from public.sales_invoices as invoice where invoice.id = invoice_id));
create policy sales_payment_read on public.sales_payments for select to authenticated
  using (exists (select from public.sales_invoices as invoice where invoice.id = invoice_id));
create policy sales_revision_read on public.sales_invoice_revisions for select to authenticated
  using (exists (select from public.sales_invoices as invoice where invoice.id = invoice_id));
create policy sales_line_cost_read on public.sales_line_costs for select to authenticated
  using ((select ash_private.has_permission('finance.read_costs')));
create policy sales_price_exception_read on public.sales_price_exceptions for select to authenticated
  using ((select ash_private.has_permission('finance.manage')) or (select ash_private.has_permission('sales.read_others'))
    or employee_id = (select auth.uid()));

revoke all on public.shop_settings, public.customers, public.cash_shifts, public.cash_discrepancies,
  public.sales_invoices, public.sales_invoice_lines, public.sales_line_costs, public.sales_payments,
  public.sales_price_exceptions, public.sales_invoice_revisions from public, anon, authenticated;
grant select on public.shop_settings, public.customers, public.cash_shifts, public.cash_discrepancies,
  public.sales_invoices, public.sales_invoice_lines, public.sales_line_costs, public.sales_payments,
  public.sales_price_exceptions, public.sales_invoice_revisions to authenticated;
revoke all on sequence public.cash_shift_seq from public, anon, authenticated;

-- Public command wrappers -----------------------------------------------------

create function public.save_shop_settings(payload jsonb)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.save_shop_settings(payload); $$;
create function public.set_price_approval_code(code text)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.set_price_approval_code(code); $$;
create function public.has_price_approval_code()
returns boolean language sql stable security invoker set search_path = ''
as $$ select ash_private.has_price_approval_code(); $$;
create function public.request_price_approval(code text)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.request_price_approval(code); $$;
create function public.save_customer(payload jsonb)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.save_customer(payload); $$;
create function public.open_shift(counted numeric, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.open_shift(counted, key); $$;
create function public.close_shift(counted numeric, note text, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.close_shift(counted, note, key); $$;
create function public.review_cash_discrepancy(target uuid, decision text, note text, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.review_cash_discrepancy(target, decision, note, key); $$;
create function public.checkout_sale(payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.checkout_sale(payload, key); $$;
create function public.revise_sale(target_invoice uuid, payload jsonb, reason text, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.revise_sale(target_invoice, payload, reason, key); $$;
create function public.cancel_sale(target_invoice uuid, reason text, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.cancel_sale(target_invoice, reason, key); $$;
create function public.pos_find_products(search text)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select ash_private.pos_find_products(search); $$;
create function public.fund_balances()
returns table (account text, balance numeric)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.fund_balances(); $$;

revoke execute on function ash_private.drawer_balance(), ash_private.payment_account(text),
  ash_private.split_money(numeric, numeric[]), ash_private.open_shift_id(uuid), ash_private.sale_snapshot(uuid),
  ash_private.lock_sale_products(uuid[]), ash_private.payload_products(jsonb),
  ash_private.reverse_sale(uuid, public.sales_invoices, uuid),
  ash_private.post_sale(uuid, public.sales_invoices, jsonb, uuid),
  ash_private.authorize_sale_correction(public.sales_invoices),
  ash_private.save_shop_settings(jsonb), ash_private.set_price_approval_code(text),
  ash_private.has_price_approval_code(), ash_private.request_price_approval(text), ash_private.save_customer(jsonb),
  ash_private.open_shift(numeric, uuid), ash_private.close_shift(numeric, text, uuid),
  ash_private.review_cash_discrepancy(uuid, text, text, uuid), ash_private.checkout_sale(jsonb, uuid),
  ash_private.revise_sale(uuid, jsonb, text, uuid), ash_private.cancel_sale(uuid, text, uuid),
  ash_private.pos_find_products(text), ash_private.fund_balances()
  from public, anon, authenticated;
grant execute on function ash_private.save_shop_settings(jsonb), ash_private.set_price_approval_code(text),
  ash_private.has_price_approval_code(), ash_private.request_price_approval(text), ash_private.save_customer(jsonb),
  ash_private.open_shift(numeric, uuid), ash_private.close_shift(numeric, text, uuid),
  ash_private.review_cash_discrepancy(uuid, text, text, uuid), ash_private.checkout_sale(jsonb, uuid),
  ash_private.revise_sale(uuid, jsonb, text, uuid), ash_private.cancel_sale(uuid, text, uuid),
  ash_private.pos_find_products(text), ash_private.fund_balances()
  to authenticated;

revoke all on function public.save_shop_settings(jsonb), public.set_price_approval_code(text),
  public.has_price_approval_code(), public.request_price_approval(text), public.save_customer(jsonb),
  public.open_shift(numeric, uuid), public.close_shift(numeric, text, uuid),
  public.review_cash_discrepancy(uuid, text, text, uuid), public.checkout_sale(jsonb, uuid),
  public.revise_sale(uuid, jsonb, text, uuid), public.cancel_sale(uuid, text, uuid),
  public.pos_find_products(text), public.fund_balances()
  from public, anon, authenticated;
grant execute on function public.save_shop_settings(jsonb), public.set_price_approval_code(text),
  public.has_price_approval_code(), public.request_price_approval(text), public.save_customer(jsonb),
  public.open_shift(numeric, uuid), public.close_shift(numeric, text, uuid),
  public.review_cash_discrepancy(uuid, text, text, uuid), public.checkout_sale(jsonb, uuid),
  public.revise_sale(uuid, jsonb, text, uuid), public.cancel_sale(uuid, text, uuid),
  public.pos_find_products(text), public.fund_balances()
  to authenticated;
