-- Phase 7 returns, custody and commissions: technician cash handovers to the
-- shop drawer, expenses, owner deposits and withdrawals, sales returns
-- (partial and full) with refunds, product warranty replacements, the repair
-- warranty period, employee compensation plans, commission earnings and
-- commission payments.
--
-- ASH decisions (9 December 2026):
-- 1. Technicians and the cashier earn commission.
-- 2. A technician earns their own percentage of the labor and inspection
--    lines of a fully paid repair invoice; parts are excluded. On a job with
--    several technicians the main technician earns all of it unless the
--    administrator sets a split.
-- 3. The cashier earns their own percentage of each fully paid sales invoice
--    they rang up, after discount.
-- 4. A cashier may take a return within 14 days of the invoice date; later
--    returns need the administrator (sales.return_late).
-- 5. Repairs carry a default warranty in days (settings), printed on the
--    repair invoice and editable per job.
-- 6. The technician starts a cash handover; the cashier confirms the amount
--    actually received. The rest stays in the technician's custody.
--
-- Money: a handover is an internal transfer (custody down, drawer up). A
-- refund takes money out of the account it is paid from. An expense, owner
-- withdrawal and commission payment take money out; an owner deposit adds it.
-- Commission is earned once, by the step that makes an invoice fully paid,
-- and never reversed by a later cancellation or return.

insert into public.permissions (code, default_roles) values
  ('sales.return_late', array['admin'])
on conflict (code) do nothing;

alter table public.inventory_movements drop constraint inventory_movements_kind_check;
alter table public.inventory_movements add constraint inventory_movements_kind_check check (kind in (
  'opening', 'purchase', 'purchase_return', 'purchase_replacement', 'purchase_correction', 'claim_rejected',
  'sale', 'sale_return', 'sale_reversal', 'adjustment', 'damage', 'damage_restore', 'write_off', 'count',
  'custody_issue', 'custody_return', 'warranty_return', 'warranty_replacement'));

alter table public.fund_movements drop constraint fund_movements_kind_check;
alter table public.fund_movements add constraint fund_movements_kind_check check (kind in (
  'supplier_payment', 'supplier_refund', 'owner_deposit', 'sale_payment', 'sale_reversal', 'cash_count_adjustment',
  'repair_deposit', 'repair_payment', 'repair_refund', 'custody_handover', 'expense', 'owner_withdrawal',
  'sale_refund', 'warranty_refund', 'commission_payment'));

alter table public.repair_job_events drop constraint repair_job_events_kind_check;
alter table public.repair_job_events add constraint repair_job_events_kind_check check (kind in ('created', 'status',
  'assigned', 'unassigned', 'rejected', 'details', 'price', 'price_increase', 'rescheduled', 'transferred',
  'part_requested', 'part_issued', 'part_rejected', 'part_usage', 'part_returned', 'part_missing_settled', 'deposit',
  'payment', 'refund', 'invoiced', 'delivered', 'delivered_with_debt', 'reopened', 'warranty_days',
  'commission_split'));

-- Repair warranty (decision 5) ------------------------------------------------------

alter table public.shop_settings
  add column repair_warranty_days integer not null default 0 check (repair_warranty_days between 0 and 3650);
-- null: the default from the settings applies.
alter table public.repair_jobs
  add column warranty_days integer check (warranty_days between 0 and 3650);
-- Fixed when the invoice is issued, so the printed warranty never changes.
alter table public.repair_invoices
  add column warranty_days integer not null default 0 check (warranty_days between 0 and 3650);

-- Technician cash handovers (decision 6) ----------------------------------------

create sequence public.custody_handover_seq;
create table public.custody_handovers (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.custody_handover_seq'),
  operation_id uuid not null unique references public.stock_operations (id),
  technician_id uuid not null references public.employees (id),
  technician_name text not null,
  amount_declared numeric(14, 2) not null check (amount_declared > 0),
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'cancelled')),
  amount_received numeric(14, 2) check (amount_received > 0 and amount_received <= amount_declared),
  note text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  closed_by uuid references public.employees (id),
  closed_by_name text,
  close_operation_id uuid references public.stock_operations (id),
  shift_id uuid references public.cash_shifts (id),
  close_note text check (length(close_note) <= 500),
  check ((status = 'pending') = (closed_at is null)),
  check ((status = 'confirmed') = (amount_received is not null))
);
create unique index custody_handovers_one_pending on public.custody_handovers (technician_id) where status = 'pending';
create index custody_handovers_status_idx on public.custody_handovers (status, created_at desc);
create index custody_handovers_closed_by_idx on public.custody_handovers (closed_by);
create index custody_handovers_close_operation_idx on public.custody_handovers (close_operation_id);
create index custody_handovers_shift_idx on public.custody_handovers (shift_id);

-- Expenses and owner money ------------------------------------------------------

create sequence public.expense_seq;
create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.expense_seq'),
  operation_id uuid not null unique references public.stock_operations (id),
  amount numeric(14, 2) not null check (amount > 0),
  description text not null check (length(btrim(description)) between 1 and 300),
  method text not null check (method in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer')),
  account text not null check (account in ('cash', 'bank_transfer', 'instapay', 'wallet')),
  expense_date date not null,
  employee_id uuid not null references public.employees (id),
  job_id uuid references public.repair_jobs (id),
  recorded_by uuid not null references public.employees (id),
  shift_id uuid references public.cash_shifts (id),
  created_at timestamptz not null default now()
);
create index expenses_date_idx on public.expenses (expense_date desc, created_at desc);
create index expenses_employee_idx on public.expenses (employee_id);
create index expenses_job_idx on public.expenses (job_id);
create index expenses_recorded_by_idx on public.expenses (recorded_by);
create index expenses_shift_idx on public.expenses (shift_id);

create table public.owner_transactions (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null unique references public.stock_operations (id),
  kind text not null check (kind in ('deposit', 'withdrawal')),
  amount numeric(14, 2) not null check (amount > 0),
  account text not null check (account in ('cash', 'bank_transfer', 'instapay', 'wallet')),
  note text check (length(note) <= 500),
  created_by uuid not null references public.employees (id),
  created_at timestamptz not null default now()
);
create index owner_transactions_created_idx on public.owner_transactions (created_at desc);
create index owner_transactions_created_by_idx on public.owner_transactions (created_by);

-- Sales returns -------------------------------------------------------------------

create sequence public.sales_return_seq;
create table public.sales_returns (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.sales_return_seq'),
  operation_id uuid not null unique references public.stock_operations (id),
  invoice_id uuid not null references public.sales_invoices (id),
  refund_amount numeric(14, 2) not null default 0 check (refund_amount >= 0),
  refund_method text not null check (refund_method in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer')),
  refund_account text not null check (refund_account in ('cash', 'bank_transfer', 'instapay', 'wallet')),
  method_differs boolean not null default false,
  late boolean not null default false,
  reason text check (length(reason) <= 500),
  created_by uuid not null references public.employees (id),
  created_by_name text not null,
  shift_id uuid references public.cash_shifts (id),
  created_at timestamptz not null default now()
);
create index sales_returns_invoice_idx on public.sales_returns (invoice_id);
create index sales_returns_created_idx on public.sales_returns (created_at desc);
create index sales_returns_created_by_idx on public.sales_returns (created_by);
create index sales_returns_shift_idx on public.sales_returns (shift_id);

-- quantity is in the invoice line's unit; quantity_base in the item's base unit.
create table public.sales_return_lines (
  id bigint generated always as identity primary key,
  return_id uuid not null references public.sales_returns (id),
  invoice_line_id bigint not null references public.sales_invoice_lines (id),
  product_id uuid not null references public.products (id),
  quantity numeric(14, 2) not null check (quantity > 0),
  quantity_base numeric(14, 2) not null check (quantity_base > 0),
  condition text not null check (condition in ('good', 'damaged')),
  refund_amount numeric(14, 2) not null check (refund_amount >= 0),
  serials text[] not null default '{}'
);
create index sales_return_lines_return_idx on public.sales_return_lines (return_id);
create index sales_return_lines_line_idx on public.sales_return_lines (invoice_line_id);
create index sales_return_lines_product_idx on public.sales_return_lines (product_id);

-- Warranty replacements -----------------------------------------------------------

create sequence public.warranty_replacement_seq;
-- outcome replaced: the faulty unit goes to damaged stock and a unit leaves
-- available stock at no charge (not a sale). refunded: no stock, the faulty
-- unit's value goes back to the customer.
create table public.warranty_replacements (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.warranty_replacement_seq'),
  operation_id uuid not null unique references public.stock_operations (id),
  invoice_id uuid not null references public.sales_invoices (id),
  invoice_line_id bigint not null references public.sales_invoice_lines (id),
  product_id uuid not null references public.products (id),
  quantity numeric(14, 2) not null check (quantity > 0),
  quantity_base numeric(14, 2) not null check (quantity_base > 0),
  outcome text not null check (outcome in ('replaced', 'refunded')),
  faulty_serials text[] not null default '{}',
  replacement_serials text[] not null default '{}',
  refund_amount numeric(14, 2) not null default 0 check (refund_amount >= 0),
  refund_method text check (refund_method in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer')),
  refund_account text check (refund_account in ('cash', 'bank_transfer', 'instapay', 'wallet')),
  method_differs boolean not null default false,
  fault text not null check (length(btrim(fault)) between 1 and 500),
  created_by uuid not null references public.employees (id),
  created_by_name text not null,
  shift_id uuid references public.cash_shifts (id),
  created_at timestamptz not null default now(),
  check ((outcome = 'refunded') = (refund_account is not null))
);
create index warranty_replacements_invoice_idx on public.warranty_replacements (invoice_id);
create index warranty_replacements_line_idx on public.warranty_replacements (invoice_line_id);
create index warranty_replacements_product_idx on public.warranty_replacements (product_id);
create index warranty_replacements_created_by_idx on public.warranty_replacements (created_by);
create index warranty_replacements_shift_idx on public.warranty_replacements (shift_id);

-- Lots (and costs) the replacement units left. Restricted to cost readers.
create table public.warranty_replacement_costs (
  id bigint generated always as identity primary key,
  warranty_id uuid not null references public.warranty_replacements (id),
  lot_id uuid not null references public.stock_lots (id),
  quantity numeric(14, 2) not null check (quantity > 0),
  unit_cost numeric(14, 4) not null check (unit_cost >= 0)
);
create index warranty_replacement_costs_warranty_idx on public.warranty_replacement_costs (warranty_id);
create index warranty_replacement_costs_lot_idx on public.warranty_replacement_costs (lot_id);

-- Every unit that came back from the customer, the lot it went back to and
-- its cost: a return in good or damaged condition, or a faulty warranty unit.
create table public.sales_returned_units (
  id bigint generated always as identity primary key,
  invoice_line_id bigint not null references public.sales_invoice_lines (id),
  lot_id uuid not null references public.stock_lots (id),
  quantity numeric(14, 2) not null check (quantity > 0),
  unit_cost numeric(14, 4) not null check (unit_cost >= 0),
  bucket text not null check (bucket in ('available', 'damaged')),
  return_line_id bigint references public.sales_return_lines (id),
  warranty_id uuid references public.warranty_replacements (id),
  check ((return_line_id is null) <> (warranty_id is null))
);
create index sales_returned_units_line_idx on public.sales_returned_units (invoice_line_id, lot_id);
create index sales_returned_units_lot_idx on public.sales_returned_units (lot_id);
create index sales_returned_units_return_line_idx on public.sales_returned_units (return_line_id);
create index sales_returned_units_warranty_idx on public.sales_returned_units (warranty_id);

-- Commissions -----------------------------------------------------------------------

-- Each save adds a row; the latest row per employee is the current plan.
create table public.compensation_plans (
  id bigint generated always as identity primary key,
  employee_id uuid not null references public.employees (id),
  pay_type text not null check (pay_type in ('salary', 'commission', 'salary_commission')),
  commission_percent numeric(5, 2) not null default 0 check (commission_percent between 0 and 100),
  salary numeric(14, 2) check (salary >= 0),
  note text check (length(note) <= 500),
  saved_by uuid references public.employees (id),
  saved_at timestamptz not null default now(),
  check (pay_type <> 'salary' or commission_percent = 0)
);
create index compensation_plans_employee_idx on public.compensation_plans (employee_id, id desc);
create index compensation_plans_saved_by_idx on public.compensation_plans (saved_by);

-- How a repair job's technician commission is shared (decision 2). No rows:
-- the main technician takes all of it.
create table public.repair_commission_splits (
  job_id uuid not null references public.repair_jobs (id),
  technician_id uuid not null references public.employees (id),
  share_percent numeric(5, 2) not null check (share_percent > 0 and share_percent <= 100),
  set_by uuid references public.employees (id),
  set_at timestamptz not null default now(),
  primary key (job_id, technician_id)
);
create index repair_commission_splits_technician_idx on public.repair_commission_splits (technician_id);
create index repair_commission_splits_set_by_idx on public.repair_commission_splits (set_by);

create table public.commission_earnings (
  id bigint generated always as identity primary key,
  employee_id uuid not null references public.employees (id),
  source_type text not null check (source_type in ('sales_invoice', 'repair_invoice')),
  source_id uuid not null,
  source_number bigint not null,
  base_amount numeric(14, 2) not null check (base_amount >= 0),
  share_percent numeric(5, 2) not null check (share_percent > 0 and share_percent <= 100),
  rate_percent numeric(5, 2) not null check (rate_percent > 0 and rate_percent <= 100),
  amount numeric(14, 2) not null check (amount > 0),
  earned_at timestamptz not null default now(),
  earned_by uuid references public.employees (id),
  unique (employee_id, source_type, source_id)
);
create index commission_earnings_source_idx on public.commission_earnings (source_type, source_id);
create index commission_earnings_employee_idx on public.commission_earnings (employee_id, earned_at desc);
create index commission_earnings_earned_by_idx on public.commission_earnings (earned_by);

create table public.commission_payments (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null unique references public.stock_operations (id),
  employee_id uuid not null references public.employees (id),
  amount numeric(14, 2) not null check (amount > 0),
  method text not null check (method in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer')),
  account text not null check (account in ('cash', 'bank_transfer', 'instapay', 'wallet')),
  note text check (length(note) <= 500),
  paid_by uuid not null references public.employees (id),
  shift_id uuid references public.cash_shifts (id),
  paid_at timestamptz not null default now()
);
create index commission_payments_employee_idx on public.commission_payments (employee_id, paid_at desc);
create index commission_payments_paid_by_idx on public.commission_payments (paid_by);
create index commission_payments_shift_idx on public.commission_payments (shift_id);

-- Helpers -----------------------------------------------------------------------

-- Money moving through the shop drawer belongs to the actor's open shift. An
-- employee who oversees the funds (finance.manage) may move drawer money
-- without a shift. Returns the shift, or null.
create function ash_private.drawer_shift(target_account text)
returns uuid language plpgsql stable security definer set search_path = ''
as $$
declare shift uuid := ash_private.open_shift_id(auth.uid());
begin
  if target_account = 'cash' and shift is null and not ash_private.has_permission('finance.manage') then
    raise exception 'ASH:no_open_shift' using errcode = 'P0001';
  end if;
  return shift;
end;
$$;

create function ash_private.check_method(pay_method text)
returns text language plpgsql immutable set search_path = ''
as $$
begin
  if pay_method is null or pay_method not in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer') then
    raise exception 'ASH:invalid_payment' using errcode = 'P0001';
  end if;
  return pay_method;
end;
$$;

create function ash_private.employee_name(target uuid)
returns text language sql stable security definer set search_path = ''
as $$ select display_name from public.employees where id = target; $$;

create function ash_private.custody_of(target uuid)
returns numeric language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(amount), 0) from public.fund_movements where account = 'custody' and custodian_id = target;
$$;

-- Days since the invoice, on the Cairo calendar.
create function ash_private.invoice_age_days(invoice public.sales_invoices)
returns integer language sql stable set search_path = ''
as $$ select ash_private.cairo_today() - (invoice.created_at at time zone 'Africa/Cairo')::date; $$;

-- Units of a sales invoice line still with the customer, in the line's unit:
-- bought, minus returned, minus warranty units refunded.
create function ash_private.line_units_out(line public.sales_invoice_lines)
returns numeric language sql stable security definer set search_path = ''
as $$
  select line.quantity
    - coalesce((select sum(quantity) from public.sales_return_lines where invoice_line_id = line.id), 0)
    - coalesce((select sum(quantity) from public.warranty_replacements
        where invoice_line_id = line.id and outcome = 'refunded'), 0);
$$;

-- What the customer paid for part of a line: the line's final amount (after
-- its share of the invoice discount), pro rata. The last units take what is
-- left, so a line never refunds more than it cost.
create function ash_private.line_refund(line public.sales_invoice_lines, amount numeric)
returns numeric language plpgsql stable security definer set search_path = ''
as $$
declare refunded numeric;
begin
  if amount = ash_private.line_units_out(line) then
    select coalesce((select sum(refund_amount) from public.sales_return_lines where invoice_line_id = line.id), 0)
      + coalesce((select sum(refund_amount) from public.warranty_replacements where invoice_line_id = line.id), 0)
    into refunded;
    return greatest(line.final_amount - refunded, 0);
  end if;
  return round(line.final_amount * amount / line.quantity, 2);
end;
$$;

-- The refund method the customer paid with (the largest payment).
create function ash_private.original_method(invoice public.sales_invoices)
returns text language sql stable security definer set search_path = ''
as $$
  select method from public.sales_payments where invoice_id = invoice.id and revision = invoice.revision
  order by amount desc, method limit 1;
$$;

create function ash_private.method_differs(invoice public.sales_invoices, pay_method text)
returns boolean language sql stable security definer set search_path = ''
as $$
  select not exists (select from public.sales_payments
    where invoice_id = invoice.id and revision = invoice.revision and method = pay_method);
$$;

-- Puts units that came back from a customer onto the lots this line's units
-- left (its sale and any warranty replacements), newest lot first, into the
-- given bucket. The caller holds the product lock.
create function ash_private.put_back_sold(operation uuid, line public.sales_invoice_lines, item public.products,
  amount numeric, target_bucket text, serials text[], movement_kind text, doc_type text, doc_id uuid,
  return_line bigint, warranty uuid, movement_note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  slot record;
  remaining numeric := amount;
  portion numeric;
  wanted text[];
begin
  if item.serialized then
    wanted := ash_private.clean_serials(serials);
    if cardinality(wanted) <> amount then raise exception 'ASH:serials_required' using errcode = 'P0001'; end if;
  elsif cardinality(serials) > 0 then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  for slot in
    with sent as (
      select cost.lot_id, cost.quantity, cost.unit_cost from public.sales_line_costs as cost where cost.line_id = line.id
      union all
      select wc.lot_id, wc.quantity, wc.unit_cost from public.warranty_replacement_costs as wc
        join public.warranty_replacements as claim on claim.id = wc.warranty_id
      where claim.invoice_line_id = line.id
    ), out_lots as (
      select sent.lot_id, sum(sent.quantity) as quantity, max(sent.unit_cost) as unit_cost from sent group by sent.lot_id
    )
    select out_lots.lot_id, out_lots.unit_cost,
      out_lots.quantity - coalesce((select sum(back.quantity) from public.sales_returned_units as back
        where back.invoice_line_id = line.id and back.lot_id = out_lots.lot_id), 0) as open_quantity
    from out_lots join public.stock_lots as lot on lot.id = out_lots.lot_id
    where not item.serialized or upper(lot.serial_number) = any (wanted)
    order by lot.received_at desc, lot.sequence desc
  loop
    exit when remaining = 0;
    continue when slot.open_quantity <= 0;
    portion := least(remaining, slot.open_quantity);
    update public.stock_lots set
      quantity_available = quantity_available + case when target_bucket = 'available' then portion else 0 end,
      quantity_damaged = quantity_damaged + case when target_bucket = 'damaged' then portion else 0 end
    where id = slot.lot_id;
    insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity, unit_cost,
      note, document_type, document_id, actor_id)
    values (operation, item.id, slot.lot_id, movement_kind, target_bucket, portion, slot.unit_cost,
      movement_note, doc_type, doc_id, auth.uid());
    insert into public.sales_returned_units (invoice_line_id, lot_id, quantity, unit_cost, bucket, return_line_id,
      warranty_id)
    values (line.id, slot.lot_id, portion, slot.unit_cost, target_bucket, return_line, warranty);
    remaining := remaining - portion;
  end loop;
  if remaining > 0 then
    raise exception '%', case when item.serialized then 'ASH:serial_not_sold' else 'ASH:return_exceeds_sold' end
      using errcode = 'P0001';
  end if;
end;
$$;

-- The invoice a return or warranty claim works on, locked, with the line.
create function ash_private.lock_sold_line(target_invoice uuid, target_line bigint,
  out invoice public.sales_invoices, out line public.sales_invoice_lines)
language plpgsql security definer set search_path = ''
as $$
begin
  select * into invoice from public.sales_invoices where id = target_invoice for update;
  if not found or not ash_private.can_read_sales_invoice(invoice.cashier_id) then
    raise exception 'ASH:not_found' using errcode = 'P0001';
  end if;
  if invoice.status = 'cancelled' then raise exception 'ASH:invoice_cancelled' using errcode = 'P0001'; end if;
  if target_line is not null then
    select * into line from public.sales_invoice_lines
      where id = target_line and invoice_id = invoice.id and revision = invoice.revision and kind = 'product';
    if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  end if;
end;
$$;

-- An entered quantity in the line's unit, as base units.
create function ash_private.line_base(line public.sales_invoice_lines, item public.products, amount numeric)
returns numeric language plpgsql stable set search_path = ''
as $$
declare converted numeric;
begin
  if amount is null or amount <= 0 or amount <> round(amount, 2) then
    raise exception 'ASH:invalid_quantity' using errcode = 'P0001';
  end if;
  converted := round(amount * line.quantity_base / line.quantity, 2);
  if converted <= 0 or item.serialized and converted <> trunc(converted) then
    raise exception 'ASH:invalid_quantity' using errcode = 'P0001';
  end if;
  return converted;
end;
$$;

-- Commission -----------------------------------------------------------------------

-- The employee's current commission percentage, or null.
create function ash_private.commission_rate(target uuid)
returns numeric language sql stable security definer set search_path = ''
as $$
  select nullif(commission_percent, 0) from public.compensation_plans
  where employee_id = target and pay_type in ('commission', 'salary_commission')
    and id = (select max(id) from public.compensation_plans where employee_id = target);
$$;

-- Decision 3: the cashier who rang a fully paid sales invoice earns their
-- percentage of its total after discount. Once per invoice.
create function ash_private.earn_sale_commission(target uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  invoice public.sales_invoices;
  rate numeric;
begin
  select * into invoice from public.sales_invoices where id = target;
  if not found or invoice.status <> 'final' or invoice.paid < invoice.total or invoice.total <= 0 then return; end if;
  if exists (select from public.commission_earnings where source_type = 'sales_invoice' and source_id = invoice.id) then
    return;
  end if;
  rate := ash_private.commission_rate(invoice.cashier_id);
  if rate is null or round(invoice.total * rate / 100, 2) <= 0 then return; end if;
  insert into public.commission_earnings (employee_id, source_type, source_id, source_number, base_amount,
    share_percent, rate_percent, amount, earned_by)
  values (invoice.cashier_id, 'sales_invoice', invoice.id, invoice.number, invoice.total, 100, rate,
    round(invoice.total * rate / 100, 2), auth.uid())
  on conflict (employee_id, source_type, source_id) do nothing;
end;
$$;

-- Decision 2: when a repair invoice is fully paid, its labor and inspection
-- (after their share of the invoice discount) earn commission for the main
-- technician, or for each technician by the administrator's split.
create function ash_private.earn_repair_commissions(target uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  invoice public.repair_invoices;
  owed numeric;
  work numeric;
  base numeric;
  slice record;
  rate numeric;
  earned numeric;
begin
  select * into invoice from public.repair_invoices where id = target;
  if not found or invoice.total <= 0 then return; end if;
  select balance into owed from public.repair_invoice_balances where invoice_id = invoice.id;
  if owed > 0 then return; end if;
  if exists (select from public.commission_earnings where source_type = 'repair_invoice' and source_id = invoice.id) then
    return;
  end if;
  select coalesce(sum(amount), 0) into work from public.repair_invoice_lines
    where invoice_id = invoice.id and kind in ('labor', 'inspection');
  base := work - case when invoice.repair_gross > 0 then round(invoice.discount * work / invoice.repair_gross, 2) else 0 end;
  if base <= 0 then return; end if;
  for slice in
    select split.technician_id, split.share_percent from public.repair_commission_splits as split
    where split.job_id = invoice.job_id
    union all
    select job.main_technician_id, 100::numeric from public.repair_jobs as job
    where job.id = invoice.job_id and job.main_technician_id is not null
      and not exists (select from public.repair_commission_splits where job_id = invoice.job_id)
  loop
    rate := ash_private.commission_rate(slice.technician_id);
    continue when rate is null;
    earned := round(base * slice.share_percent / 100 * rate / 100, 2);
    continue when earned <= 0;
    insert into public.commission_earnings (employee_id, source_type, source_id, source_number, base_amount,
      share_percent, rate_percent, amount, earned_by)
    values (slice.technician_id, 'repair_invoice', invoice.id, invoice.number, base, slice.share_percent, rate,
      earned, auth.uid())
    on conflict (employee_id, source_type, source_id) do nothing;
  end loop;
end;
$$;

-- The commands that make an invoice fully paid now also earn its commission
-- in the same transaction. The Phase 5 and 6 bodies are kept unchanged under
-- a new name; a retried request earns nothing twice.
alter function ash_private.checkout_sale(jsonb, uuid) rename to checkout_sale_base;
alter function ash_private.finalize_repair_invoice(uuid, jsonb, uuid) rename to finalize_repair_invoice_base;
alter function ash_private.collect_repair_debt(uuid, jsonb, uuid) rename to collect_repair_debt_base;
revoke all on function ash_private.checkout_sale_base(jsonb, uuid), ash_private.finalize_repair_invoice_base(uuid, jsonb, uuid),
  ash_private.collect_repair_debt_base(uuid, jsonb, uuid) from public, anon, authenticated;

create function ash_private.checkout_sale(payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare saved uuid;
begin
  saved := ash_private.checkout_sale_base(payload, key);
  perform ash_private.earn_sale_commission(saved);
  return saved;
end;
$$;

-- Also fixes the repair warranty printed on the invoice (decision 5).
create function ash_private.finalize_repair_invoice(target uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare saved uuid;
begin
  saved := ash_private.finalize_repair_invoice_base(target, payload, key);
  update public.repair_invoices as invoice set warranty_days = coalesce(job.warranty_days,
      (select repair_warranty_days from public.shop_settings where id = 1), 0)
    from public.repair_jobs as job
    where invoice.id = saved and job.id = invoice.job_id;
  perform ash_private.earn_repair_commissions(saved);
  return saved;
end;
$$;

create function ash_private.collect_repair_debt(target_invoice uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare saved uuid;
begin
  saved := ash_private.collect_repair_debt_base(target_invoice, payload, key);
  perform ash_private.earn_repair_commissions(target_invoice);
  return saved;
end;
$$;

-- An invoice with returns or warranty claims can no longer be edited or
-- cancelled: its stock and money already moved back in part.
create or replace function ash_private.authorize_sale_correction(invoice public.sales_invoices)
returns uuid language plpgsql stable security definer set search_path = ''
as $$
declare actor_shift uuid := ash_private.open_shift_id(auth.uid());
begin
  if invoice.status = 'cancelled' then raise exception 'ASH:invoice_cancelled' using errcode = 'P0001'; end if;
  if exists (select from public.sales_returns where invoice_id = invoice.id)
    or exists (select from public.warranty_replacements where invoice_id = invoice.id) then
    raise exception 'ASH:invoice_has_returns' using errcode = 'P0001';
  end if;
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

-- Custody handovers ----------------------------------------------------------------

-- The technician says how much cash they are handing over (decision 6).
create function ash_private.start_custody_handover(amount numeric, note text, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  saved uuid;
begin
  perform ash_private.require_permission('finance.start_handover');
  if amount is null or amount <= 0 or amount <> round(amount, 2) or amount > 999999999 then
    raise exception 'ASH:invalid_amount' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('custody_handover', key,
    jsonb_build_object('amount', amount, 'note', note));
  if replay then return (select id from public.custody_handovers where operation_id = operation); end if;
  perform 1 from public.employees where id = auth.uid() for update;
  if amount > ash_private.custody_of(auth.uid()) then
    raise exception 'ASH:exceeds_custody' using errcode = 'P0001';
  end if;
  insert into public.custody_handovers (operation_id, technician_id, technician_name, amount_declared, note)
  values (operation, auth.uid(), ash_private.employee_name(auth.uid()), amount, ash_private.clean_note(note))
  returning id into saved;
  return saved;
exception when unique_violation then
  raise exception 'ASH:handover_pending' using errcode = 'P0001';
end;
$$;

-- The cashier counts the cash and records what actually arrived. It moves
-- from the technician's custody into the drawer: an internal transfer, not
-- revenue. A second confirmation of the same handover moves nothing.
create function ash_private.confirm_custody_handover(target uuid, received numeric, note text, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  handover public.custody_handovers;
  shift uuid;
begin
  perform ash_private.require_permission('finance.receive_custody');
  if received is null or received <= 0 or received <> round(received, 2) then
    raise exception 'ASH:invalid_amount' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('custody_receive', key,
    jsonb_build_object('handover', target, 'received', received, 'note', note));
  if replay then return; end if;
  select * into handover from public.custody_handovers where id = target for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if handover.status <> 'pending' then raise exception 'ASH:handover_closed' using errcode = 'P0001'; end if;
  if handover.technician_id = auth.uid() then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  if received > handover.amount_declared then raise exception 'ASH:exceeds_declared' using errcode = 'P0001'; end if;
  perform 1 from public.employees where id = handover.technician_id for update;
  if received > ash_private.custody_of(handover.technician_id) then
    raise exception 'ASH:exceeds_custody' using errcode = 'P0001';
  end if;
  shift := ash_private.drawer_shift('cash');
  insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id, note,
    shift_id, custodian_id)
  values
    (operation, 'custody', 'custody_handover', -received, 'custody_handover', handover.id, auth.uid(),
      'تسليم عهدة ' || handover.number, shift, handover.technician_id),
    (operation, 'cash', 'custody_handover', received, 'custody_handover', handover.id, auth.uid(),
      'تسليم عهدة ' || handover.number || ' من ' || handover.technician_name, shift, null);
  update public.custody_handovers set status = 'confirmed', amount_received = received, closed_at = now(),
    closed_by = auth.uid(), closed_by_name = ash_private.employee_name(auth.uid()), close_operation_id = operation,
    shift_id = shift, close_note = ash_private.clean_note(confirm_custody_handover.note)
  where id = handover.id;
end;
$$;

-- The technician withdraws a pending handover, or the cashier turns it down
-- (no cash arrived). Nothing moves.
create function ash_private.cancel_custody_handover(target uuid, note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare handover public.custody_handovers;
begin
  select * into handover from public.custody_handovers where id = target for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if not (handover.technician_id = auth.uid() and ash_private.has_permission('finance.start_handover')
      or ash_private.has_permission('finance.receive_custody') or ash_private.has_permission('finance.manage')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if handover.status <> 'pending' then raise exception 'ASH:handover_closed' using errcode = 'P0001'; end if;
  update public.custody_handovers set status = 'cancelled', closed_at = now(), closed_by = auth.uid(),
    closed_by_name = ash_private.employee_name(auth.uid()), close_note = ash_private.clean_note(cancel_custody_handover.note)
  where id = handover.id;
end;
$$;

-- Expenses and owner money --------------------------------------------------------

-- payload: {amount, description, method, expense_date, employee_id, job_id}
create function ash_private.record_expense(payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  pay_amount numeric;
  pay_method text;
  target_account text;
  spent_on date;
  responsible uuid;
  shift uuid;
  saved public.expenses;
begin
  if not (ash_private.has_permission('finance.record_expense') or ash_private.has_permission('finance.manage')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  pay_amount := ash_private.money(payload ->> 'amount');
  if pay_amount <= 0 then raise exception 'ASH:invalid_amount' using errcode = 'P0001'; end if;
  if ash_private.clean_text(payload ->> 'description') is null then
    raise exception 'ASH:description_required' using errcode = 'P0001';
  end if;
  pay_method := ash_private.check_method(coalesce(payload ->> 'method', 'cash'));
  target_account := ash_private.payment_account(pay_method);
  spent_on := coalesce(nullif(payload ->> 'expense_date', '')::date, ash_private.cairo_today());
  if spent_on > ash_private.cairo_today() then raise exception 'ASH:future_date' using errcode = 'P0001'; end if;
  responsible := coalesce(nullif(payload ->> 'employee_id', '')::uuid, auth.uid());
  if not exists (select from public.employees where id = responsible) then
    raise exception 'ASH:not_found' using errcode = 'P0001';
  end if;
  if nullif(payload ->> 'job_id', '') is not null
    and not exists (select from public.repair_jobs where id = (payload ->> 'job_id')::uuid) then
    raise exception 'ASH:not_found' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('expense', key, payload);
  if replay then return (select id from public.expenses where operation_id = operation); end if;
  shift := ash_private.drawer_shift(target_account);
  insert into public.expenses (operation_id, amount, description, method, account, expense_date, employee_id, job_id,
    recorded_by, shift_id)
  values (operation, pay_amount, ash_private.clean_text(payload ->> 'description'), pay_method, target_account,
    spent_on, responsible, nullif(payload ->> 'job_id', '')::uuid, auth.uid(), shift)
  returning * into saved;
  insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id, note,
    shift_id)
  values (operation, target_account, 'expense', -pay_amount, 'expense', saved.id, auth.uid(),
    left('مصروف: ' || saved.description, 500), shift);
  return saved.id;
exception
  when check_violation then raise exception 'ASH:invalid' using errcode = 'P0001';
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- Owner deposits and withdrawals are not revenue or expenses.
-- payload: {kind, amount, method, note}
create function ash_private.record_owner_transaction(payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  entry_kind text := payload ->> 'kind';
  pay_amount numeric;
  target_account text;
  saved uuid;
begin
  perform ash_private.require_permission('finance.manage');
  if jsonb_typeof(payload) is distinct from 'object' or entry_kind is null
    or entry_kind not in ('deposit', 'withdrawal') then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  pay_amount := ash_private.money(payload ->> 'amount');
  if pay_amount <= 0 then raise exception 'ASH:invalid_amount' using errcode = 'P0001'; end if;
  target_account := ash_private.payment_account(ash_private.check_method(coalesce(payload ->> 'method', 'cash')));
  select * into operation, replay from ash_private.begin_operation('owner_money', key, payload);
  if replay then return (select id from public.owner_transactions where operation_id = operation); end if;
  insert into public.owner_transactions (operation_id, kind, amount, account, note, created_by)
  values (operation, entry_kind, pay_amount, target_account, ash_private.clean_note(payload ->> 'note'), auth.uid())
  returning id into saved;
  insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id, note,
    shift_id)
  values (operation, target_account, 'owner_' || entry_kind,
    case entry_kind when 'deposit' then pay_amount else -pay_amount end, 'owner_transaction', saved, auth.uid(),
    ash_private.clean_note(payload ->> 'note'), ash_private.open_shift_id(auth.uid()));
  return saved;
end;
$$;

-- Sales returns -------------------------------------------------------------------

-- payload: {lines: [{line_id, quantity, condition, serials}], refund_method, reason}
-- Good units go back to the lots they left; damaged units go to damaged
-- stock. The refund is the lines' price after the invoice discount.
create function ash_private.create_sales_return(target_invoice uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  invoice public.sales_invoices;
  line public.sales_invoice_lines;
  item public.products;
  entry jsonb;
  v_quantity numeric;
  v_base numeric;
  v_condition text;
  v_refund numeric;
  total_refund numeric := 0;
  pay_method text;
  target_account text;
  shift uuid;
  saved public.sales_returns;
  saved_line bigint;
  seen bigint[] := '{}';
  is_late boolean;
  sold record;
begin
  if not (ash_private.has_permission('sales.returns') or ash_private.has_permission('sales.return_late')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(payload) is distinct from 'object' or jsonb_typeof(payload -> 'lines') is distinct from 'array'
    or jsonb_array_length(payload -> 'lines') = 0 or jsonb_array_length(payload -> 'lines') > 100 then
    raise exception 'ASH:lines_required' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('sales_return', key,
    jsonb_build_object('invoice', target_invoice, 'payload', payload));
  if replay then return (select id from public.sales_returns where operation_id = operation); end if;
  select * into sold from ash_private.lock_sold_line(target_invoice, null);
  invoice := sold.invoice;
  -- Decision 4: 14 days for the cashier, later only with sales.return_late.
  is_late := ash_private.invoice_age_days(invoice) > 14;
  if is_late and not ash_private.has_permission('sales.return_late') then
    raise exception 'ASH:return_window_closed' using errcode = 'P0001';
  end if;
  if not is_late and not ash_private.has_permission('sales.returns')
    and not ash_private.has_permission('sales.return_late') then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  pay_method := ash_private.check_method(coalesce(nullif(payload ->> 'refund_method', ''),
    ash_private.original_method(invoice), 'cash'));
  target_account := ash_private.payment_account(pay_method);
  shift := ash_private.drawer_shift(target_account);
  perform ash_private.lock_sale_products(array(
    select line_row.product_id from public.sales_invoice_lines as line_row
    where line_row.invoice_id = invoice.id and line_row.revision = invoice.revision
      and line_row.id = any (array(select (e ->> 'line_id')::bigint from jsonb_array_elements(payload -> 'lines') as e))
      and line_row.product_id is not null));

  insert into public.sales_returns (operation_id, invoice_id, refund_method, refund_account, method_differs, late,
    reason, created_by, created_by_name, shift_id)
  values (operation, invoice.id, pay_method, target_account, ash_private.method_differs(invoice, pay_method), is_late,
    ash_private.clean_note(payload ->> 'reason'), auth.uid(), ash_private.employee_name(auth.uid()), shift)
  returning * into saved;

  for entry in select * from jsonb_array_elements(payload -> 'lines') loop
    if jsonb_typeof(entry) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
    select * into sold from ash_private.lock_sold_line(target_invoice, (entry ->> 'line_id')::bigint);
    line := sold.line;
    if line.id = any (seen) then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
    seen := seen || line.id;
    v_condition := coalesce(entry ->> 'condition', 'good');
    if v_condition not in ('good', 'damaged') then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
    select * into item from public.products where id = line.product_id;
    v_quantity := (entry ->> 'quantity')::numeric;
    v_base := ash_private.line_base(line, item, v_quantity);
    -- Quantity left: bought minus earlier returns, read under the invoice lock.
    if v_quantity > ash_private.line_units_out(line) then
      raise exception 'ASH:return_exceeds_sold' using errcode = 'P0001', detail = 'line ' || line.line_no;
    end if;
    v_refund := ash_private.line_refund(line, v_quantity);
    insert into public.sales_return_lines (return_id, invoice_line_id, product_id, quantity, quantity_base, condition,
      refund_amount, serials)
    values (saved.id, line.id, item.id, v_quantity, v_base, v_condition, v_refund,
      ash_private.clean_serials(array(select jsonb_array_elements_text(coalesce(entry -> 'serials', '[]')))))
    returning id into saved_line;
    perform ash_private.put_back_sold(operation, line, item, v_base,
      case v_condition when 'good' then 'available' else 'damaged' end,
      array(select jsonb_array_elements_text(coalesce(entry -> 'serials', '[]'))), 'sale_return', 'sales_return',
      saved.id, saved_line, null, 'مرتجع ' || saved.number);
    total_refund := total_refund + v_refund;
  end loop;

  update public.sales_returns set refund_amount = total_refund where id = saved.id;
  if total_refund > 0 then
    insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id,
      note, shift_id)
    values (operation, target_account, 'sale_refund', -total_refund, 'sales_return', saved.id, auth.uid(),
      'مرتجع ' || saved.number || ' من فاتورة ' || invoice.number, shift);
  end if;
  return saved.id;
exception
  when check_violation then raise exception 'ASH:invalid' using errcode = 'P0001';
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- Warranty replacements -----------------------------------------------------------

-- payload: {line_id, quantity, serials (faulty), replacement_serials,
--   refund_method, fault}. Inside the item's warranty days: a unit from
-- available stock replaces the faulty one, which goes to damaged stock; this
-- is not a sale. Without stock, the unit's value is refunded.
create function ash_private.claim_warranty(target_invoice uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  invoice public.sales_invoices;
  line public.sales_invoice_lines;
  item public.products;
  v_quantity numeric;
  v_base numeric;
  v_outcome text;
  replacement text[];
  pay_method text;
  target_account text;
  shift uuid;
  v_refund numeric := 0;
  saved public.warranty_replacements;
  portion record;
  sold record;
begin
  if not (ash_private.has_permission('sales.returns') or ash_private.has_permission('sales.return_late')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if ash_private.clean_note(payload ->> 'fault') is null then
    raise exception 'ASH:fault_required' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('warranty_claim', key,
    jsonb_build_object('invoice', target_invoice, 'payload', payload));
  if replay then return (select id from public.warranty_replacements where operation_id = operation); end if;
  select * into sold from ash_private.lock_sold_line(target_invoice, (payload ->> 'line_id')::bigint);
  invoice := sold.invoice;
  line := sold.line;
  item := ash_private.lock_product(line.product_id);
  if coalesce(item.warranty_days, 0) = 0 then raise exception 'ASH:no_warranty' using errcode = 'P0001'; end if;
  if ash_private.invoice_age_days(invoice) > item.warranty_days then
    raise exception 'ASH:warranty_expired' using errcode = 'P0001';
  end if;
  v_quantity := (payload ->> 'quantity')::numeric;
  v_base := ash_private.line_base(line, item, v_quantity);
  if v_quantity > ash_private.line_units_out(line) then
    raise exception 'ASH:return_exceeds_sold' using errcode = 'P0001';
  end if;
  replacement := ash_private.clean_serials(array(select jsonb_array_elements_text(
    coalesce(payload -> 'replacement_serials', '[]'))));
  if ash_private.available_quantity(item.id) >= v_base then
    v_outcome := 'replaced';
    if item.serialized and cardinality(replacement) <> v_base then
      raise exception 'ASH:serials_required' using errcode = 'P0001';
    end if;
  else
    v_outcome := 'refunded';
    pay_method := ash_private.check_method(coalesce(nullif(payload ->> 'refund_method', ''),
      ash_private.original_method(invoice), 'cash'));
    target_account := ash_private.payment_account(pay_method);
    v_refund := ash_private.line_refund(line, v_quantity);
  end if;
  shift := case when v_outcome = 'refunded' then ash_private.drawer_shift(target_account)
    else ash_private.open_shift_id(auth.uid()) end;
  insert into public.warranty_replacements (operation_id, invoice_id, invoice_line_id, product_id, quantity,
    quantity_base, outcome, faulty_serials, replacement_serials, refund_amount, refund_method, refund_account,
    method_differs, fault, created_by, created_by_name, shift_id)
  values (operation, invoice.id, line.id, item.id, v_quantity, v_base, v_outcome,
    ash_private.clean_serials(array(select jsonb_array_elements_text(coalesce(payload -> 'serials', '[]')))),
    case when v_outcome = 'replaced' then replacement else '{}' end, v_refund, pay_method, target_account,
    pay_method is not null and ash_private.method_differs(invoice, pay_method),
    ash_private.clean_note(payload ->> 'fault'), auth.uid(), ash_private.employee_name(auth.uid()), shift)
  returning * into saved;
  -- The faulty unit comes back and is never sellable.
  perform ash_private.put_back_sold(operation, line, item, v_base, 'damaged',
    array(select jsonb_array_elements_text(coalesce(payload -> 'serials', '[]'))), 'warranty_return',
    'warranty_replacement', saved.id, null, saved.id, 'ضمان ' || saved.number);
  if v_outcome = 'replaced' then
    for portion in select * from ash_private.take_stock(operation, item, v_base, 'warranty_replacement', 'available',
        null, replacement, null, 'ضمان ' || saved.number, null, 'warranty_replacement', saved.id) loop
      insert into public.warranty_replacement_costs (warranty_id, lot_id, quantity, unit_cost)
      values (saved.id, portion.lot_id, portion.quantity, portion.unit_cost);
    end loop;
  elsif v_refund > 0 then
    insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id,
      note, shift_id)
    values (operation, target_account, 'warranty_refund', -v_refund, 'warranty_replacement', saved.id, auth.uid(),
      'ضمان ' || saved.number || ' من فاتورة ' || invoice.number, shift);
  end if;
  return saved.id;
exception
  when check_violation then raise exception 'ASH:invalid' using errcode = 'P0001';
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- What can still come back on each line of an invoice, for the return screen.
create function ash_private.returnable_lines(target_invoice uuid)
returns table (line_id bigint, units_out numeric, serials_out text[])
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select from public.sales_invoices as invoice
      where invoice.id = target_invoice and ash_private.can_read_sales_invoice(invoice.cashier_id)) then
    raise exception 'ASH:not_found' using errcode = 'P0001';
  end if;
  return query
    select line.id, ash_private.line_units_out(line),
      coalesce(array(
        select upper(serial) from unnest(line.serials || coalesce((select array_agg(s) from public.warranty_replacements
            as claim, unnest(claim.replacement_serials) as s where claim.invoice_line_id = line.id), '{}')) as serial
        except
        select upper(s) from public.sales_return_lines as back, unnest(back.serials) as s
          where back.invoice_line_id = line.id
        except
        select upper(s) from public.warranty_replacements as claim, unnest(claim.faulty_serials) as s
          where claim.invoice_line_id = line.id), '{}')
    from public.sales_invoices as invoice
    join public.sales_invoice_lines as line on line.invoice_id = invoice.id and line.revision = invoice.revision
    where invoice.id = target_invoice and line.kind = 'product'
    order by line.line_no;
end;
$$;

-- Repair warranty and commission split ----------------------------------------------

create function ash_private.save_repair_warranty_default(days integer)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform ash_private.require_permission('finance.manage');
  if days is null or days < 0 or days > 3650 then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  update public.shop_settings set repair_warranty_days = days, updated_at = now(), updated_by = auth.uid() where id = 1;
end;
$$;

-- Per job; null goes back to the default. Fixed on the invoice when issued.
create function ash_private.set_repair_warranty(target uuid, days integer)
returns void language plpgsql security definer set search_path = ''
as $$
declare job public.repair_jobs;
begin
  if not (ash_private.has_permission('repairs.intake') or ash_private.has_permission('repairs.bill')
      or ash_private.has_permission('finance.manage')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if days is not null and (days < 0 or days > 3650) then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  job := ash_private.lock_job(target);
  if job.warranty_days is not distinct from days then return; end if;
  update public.repair_jobs set warranty_days = days, updated_at = now() where id = job.id;
  perform ash_private.log_job(job.id, 'warranty_days', null, null, null,
    jsonb_build_object('from', job.warranty_days, 'to', days), null);
end;
$$;

-- shares: [{technician_id, percent}] adding up to 100; empty clears the split.
create function ash_private.set_commission_split(target uuid, shares jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  job public.repair_jobs;
  entry jsonb;
  total numeric := 0;
  v_share numeric;
begin
  perform ash_private.require_permission('commissions.manage');
  if jsonb_typeof(shares) is distinct from 'array' or jsonb_array_length(shares) > 10 then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  job := ash_private.lock_job(target);
  delete from public.repair_commission_splits where job_id = job.id;
  for entry in select * from jsonb_array_elements(shares) loop
    v_share := (entry ->> 'percent')::numeric;
    if v_share is null or v_share <= 0 or v_share > 100 or v_share <> round(v_share, 2) then
      raise exception 'ASH:invalid_split' using errcode = 'P0001';
    end if;
    if not exists (select from public.employees where id = (entry ->> 'technician_id')::uuid and role = 'technician') then
      raise exception 'ASH:invalid_technician' using errcode = 'P0001';
    end if;
    insert into public.repair_commission_splits (job_id, technician_id, share_percent, set_by)
    values (job.id, (entry ->> 'technician_id')::uuid, v_share, auth.uid());
    total := total + v_share;
  end loop;
  if jsonb_array_length(shares) > 0 and total <> 100 then raise exception 'ASH:invalid_split' using errcode = 'P0001'; end if;
  perform ash_private.log_job(job.id, 'commission_split', null, null, null, jsonb_build_object('shares', shares), null);
exception
  when unique_violation then raise exception 'ASH:invalid_split' using errcode = 'P0001';
  when invalid_text_representation then raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- Compensation and commission payments ------------------------------------------------

-- payload: {pay_type, commission_percent, salary, note}
create function ash_private.save_compensation_plan(target uuid, payload jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  v_type text := payload ->> 'pay_type';
  v_rate numeric;
begin
  perform ash_private.require_permission('commissions.manage');
  if jsonb_typeof(payload) is distinct from 'object' or v_type is null
    or v_type not in ('salary', 'commission', 'salary_commission') then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  v_rate := case when v_type = 'salary' then 0 else coalesce(nullif(payload ->> 'commission_percent', '')::numeric, 0) end;
  if v_rate < 0 or v_rate > 100 or v_rate <> round(v_rate, 2) or v_type <> 'salary' and v_rate = 0 then
    raise exception 'ASH:invalid_percent' using errcode = 'P0001';
  end if;
  if not exists (select from public.employees where id = target) then
    raise exception 'ASH:not_found' using errcode = 'P0001';
  end if;
  insert into public.compensation_plans (employee_id, pay_type, commission_percent, salary, note, saved_by)
  values (target, v_type, v_rate,
    case when v_type <> 'commission' and nullif(payload ->> 'salary', '') is not null
      then ash_private.money(payload ->> 'salary') end,
    ash_private.clean_note(payload ->> 'note'), auth.uid());
exception
  when check_violation or invalid_text_representation then raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

create function ash_private.commission_owed(target uuid)
returns numeric language sql stable security definer set search_path = ''
as $$
  select coalesce((select sum(amount) from public.commission_earnings where employee_id = target), 0)
    - coalesce((select sum(amount) from public.commission_payments where employee_id = target), 0);
$$;

-- Pays earned commission from the account chosen now; never more than owed.
-- payload: {amount, method, note}
create function ash_private.pay_commission(target uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  pay_amount numeric;
  pay_method text;
  target_account text;
  shift uuid;
  saved uuid;
begin
  perform ash_private.require_permission('commissions.manage');
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  pay_amount := ash_private.money(payload ->> 'amount');
  if pay_amount <= 0 then raise exception 'ASH:invalid_amount' using errcode = 'P0001'; end if;
  pay_method := ash_private.check_method(coalesce(payload ->> 'method', 'cash'));
  target_account := ash_private.payment_account(pay_method);
  select * into operation, replay from ash_private.begin_operation('commission_payment', key,
    jsonb_build_object('employee', target, 'payload', payload));
  if replay then return (select id from public.commission_payments where operation_id = operation); end if;
  perform 1 from public.employees where id = target for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if pay_amount > ash_private.commission_owed(target) then
    raise exception 'ASH:exceeds_owed' using errcode = 'P0001';
  end if;
  shift := ash_private.drawer_shift(target_account);
  insert into public.commission_payments (operation_id, employee_id, amount, method, account, note, paid_by, shift_id)
  values (operation, target, pay_amount, pay_method, target_account, ash_private.clean_note(payload ->> 'note'),
    auth.uid(), shift)
  returning id into saved;
  insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id, note,
    shift_id)
  values (operation, target_account, 'commission_payment', -pay_amount, 'commission_payment', saved, auth.uid(),
    'عمولة ' || ash_private.employee_name(target), shift);
  return saved;
end;
$$;

-- Reads -----------------------------------------------------------------------------

create function ash_private.commission_summary()
returns table (employee_id uuid, display_name text, role text, active boolean, pay_type text,
  commission_percent numeric, salary numeric, earned numeric, paid numeric, owed numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform ash_private.require_permission('commissions.manage');
  return query
    select employee.id, employee.display_name, employee.role::text, employee.active, plan.pay_type,
      plan.commission_percent, plan.salary,
      coalesce((select sum(amount) from public.commission_earnings where commission_earnings.employee_id = employee.id), 0)::numeric,
      coalesce((select sum(amount) from public.commission_payments where commission_payments.employee_id = employee.id), 0)::numeric,
      ash_private.commission_owed(employee.id)
    from public.employees as employee
    left join lateral (select * from public.compensation_plans as p where p.employee_id = employee.id
      order by p.id desc limit 1) as plan on true
    order by employee.active desc, employee.display_name;
end;
$$;

-- Names of employees for expense and commission screens.
create function ash_private.staff_names()
returns table (id uuid, display_name text, role text, active boolean)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (ash_private.has_permission('finance.record_expense') or ash_private.has_permission('finance.manage')
      or ash_private.has_permission('commissions.manage') or ash_private.has_permission('finance.receive_custody')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  return query select employee.id, employee.display_name, employee.role::text, employee.active
    from public.employees as employee order by employee.display_name;
end;
$$;

-- Row-level security ----------------------------------------------------------

alter table public.custody_handovers enable row level security;
alter table public.expenses enable row level security;
alter table public.owner_transactions enable row level security;
alter table public.sales_returns enable row level security;
alter table public.sales_return_lines enable row level security;
alter table public.warranty_replacements enable row level security;
alter table public.warranty_replacement_costs enable row level security;
alter table public.sales_returned_units enable row level security;
alter table public.compensation_plans enable row level security;
alter table public.repair_commission_splits enable row level security;
alter table public.commission_earnings enable row level security;
alter table public.commission_payments enable row level security;

create policy custody_handover_read on public.custody_handovers for select to authenticated
  using (technician_id = (select auth.uid()) or (select ash_private.has_permission('finance.receive_custody'))
    or (select ash_private.has_permission('finance.manage')));
create policy expense_read on public.expenses for select to authenticated
  using ((select ash_private.has_permission('finance.manage')) or recorded_by = (select auth.uid()));
create policy owner_transaction_read on public.owner_transactions for select to authenticated
  using ((select ash_private.has_permission('finance.manage')));
create policy sales_return_read on public.sales_returns for select to authenticated
  using (exists (select from public.sales_invoices as invoice where invoice.id = invoice_id));
create policy sales_return_line_read on public.sales_return_lines for select to authenticated
  using (exists (select from public.sales_returns as entry where entry.id = return_id));
create policy warranty_read on public.warranty_replacements for select to authenticated
  using (exists (select from public.sales_invoices as invoice where invoice.id = invoice_id));
create policy warranty_cost_read on public.warranty_replacement_costs for select to authenticated
  using ((select ash_private.has_permission('finance.read_costs')));
create policy returned_unit_read on public.sales_returned_units for select to authenticated
  using ((select ash_private.has_permission('finance.read_costs')));
create policy compensation_plan_read on public.compensation_plans for select to authenticated
  using ((select ash_private.has_permission('commissions.manage')));
create policy commission_split_read on public.repair_commission_splits for select to authenticated
  using ((select ash_private.has_permission('commissions.manage')));
create policy commission_earning_read on public.commission_earnings for select to authenticated
  using ((select ash_private.has_permission('commissions.manage')));
create policy commission_payment_read on public.commission_payments for select to authenticated
  using ((select ash_private.has_permission('commissions.manage')));

revoke all on public.custody_handovers, public.expenses, public.owner_transactions, public.sales_returns,
  public.sales_return_lines, public.warranty_replacements, public.warranty_replacement_costs,
  public.sales_returned_units, public.compensation_plans, public.repair_commission_splits,
  public.commission_earnings, public.commission_payments from public, anon, authenticated;
grant select on public.custody_handovers, public.expenses, public.owner_transactions, public.sales_returns,
  public.sales_return_lines, public.warranty_replacements, public.warranty_replacement_costs,
  public.sales_returned_units, public.compensation_plans, public.repair_commission_splits,
  public.commission_earnings, public.commission_payments to authenticated;
revoke all on sequence public.custody_handover_seq, public.expense_seq, public.sales_return_seq,
  public.warranty_replacement_seq from public, anon, authenticated;

-- Public command wrappers -----------------------------------------------------

create function public.start_custody_handover(amount numeric, note text, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.start_custody_handover(amount, note, key); $$;
create function public.confirm_custody_handover(target uuid, received numeric, note text, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.confirm_custody_handover(target, received, note, key); $$;
create function public.cancel_custody_handover(target uuid, note text)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.cancel_custody_handover(target, note); $$;
create function public.record_expense(payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.record_expense(payload, key); $$;
create function public.record_owner_transaction(payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.record_owner_transaction(payload, key); $$;
create function public.create_sales_return(target_invoice uuid, payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.create_sales_return(target_invoice, payload, key); $$;
create function public.claim_warranty(target_invoice uuid, payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.claim_warranty(target_invoice, payload, key); $$;
create function public.returnable_lines(target_invoice uuid)
returns table (line_id bigint, units_out numeric, serials_out text[])
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.returnable_lines(target_invoice); $$;
create function public.save_repair_warranty_default(days integer)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.save_repair_warranty_default(days); $$;
create function public.set_repair_warranty(target uuid, days integer)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.set_repair_warranty(target, days); $$;
create function public.set_commission_split(target uuid, shares jsonb)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.set_commission_split(target, shares); $$;
create function public.save_compensation_plan(target uuid, payload jsonb)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.save_compensation_plan(target, payload); $$;
create function public.pay_commission(target uuid, payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.pay_commission(target, payload, key); $$;
create function public.commission_summary()
returns table (employee_id uuid, display_name text, role text, active boolean, pay_type text,
  commission_percent numeric, salary numeric, earned numeric, paid numeric, owed numeric)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.commission_summary(); $$;
create function public.staff_names()
returns table (id uuid, display_name text, role text, active boolean)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.staff_names(); $$;

-- Internal helpers: no direct calls.
revoke all on function ash_private.drawer_shift(text), ash_private.check_method(text), ash_private.employee_name(uuid),
  ash_private.custody_of(uuid), ash_private.invoice_age_days(public.sales_invoices),
  ash_private.line_units_out(public.sales_invoice_lines), ash_private.line_refund(public.sales_invoice_lines, numeric),
  ash_private.original_method(public.sales_invoices), ash_private.method_differs(public.sales_invoices, text),
  ash_private.put_back_sold(uuid, public.sales_invoice_lines, public.products, numeric, text, text[], text, text, uuid,
    bigint, uuid, text),
  ash_private.lock_sold_line(uuid, bigint), ash_private.line_base(public.sales_invoice_lines, public.products, numeric),
  ash_private.commission_rate(uuid), ash_private.earn_sale_commission(uuid), ash_private.earn_repair_commissions(uuid),
  ash_private.commission_owed(uuid)
  from public, anon, authenticated;

revoke all on function ash_private.checkout_sale(jsonb, uuid), ash_private.finalize_repair_invoice(uuid, jsonb, uuid),
  ash_private.collect_repair_debt(uuid, jsonb, uuid), ash_private.start_custody_handover(numeric, text, uuid),
  ash_private.confirm_custody_handover(uuid, numeric, text, uuid), ash_private.cancel_custody_handover(uuid, text),
  ash_private.record_expense(jsonb, uuid), ash_private.record_owner_transaction(jsonb, uuid),
  ash_private.create_sales_return(uuid, jsonb, uuid), ash_private.claim_warranty(uuid, jsonb, uuid),
  ash_private.returnable_lines(uuid), ash_private.save_repair_warranty_default(integer),
  ash_private.set_repair_warranty(uuid, integer), ash_private.set_commission_split(uuid, jsonb),
  ash_private.save_compensation_plan(uuid, jsonb), ash_private.pay_commission(uuid, jsonb, uuid),
  ash_private.commission_summary(), ash_private.staff_names()
  from public, anon, authenticated;
grant execute on function ash_private.checkout_sale(jsonb, uuid), ash_private.finalize_repair_invoice(uuid, jsonb, uuid),
  ash_private.collect_repair_debt(uuid, jsonb, uuid), ash_private.start_custody_handover(numeric, text, uuid),
  ash_private.confirm_custody_handover(uuid, numeric, text, uuid), ash_private.cancel_custody_handover(uuid, text),
  ash_private.record_expense(jsonb, uuid), ash_private.record_owner_transaction(jsonb, uuid),
  ash_private.create_sales_return(uuid, jsonb, uuid), ash_private.claim_warranty(uuid, jsonb, uuid),
  ash_private.returnable_lines(uuid), ash_private.save_repair_warranty_default(integer),
  ash_private.set_repair_warranty(uuid, integer), ash_private.set_commission_split(uuid, jsonb),
  ash_private.save_compensation_plan(uuid, jsonb), ash_private.pay_commission(uuid, jsonb, uuid),
  ash_private.commission_summary(), ash_private.staff_names()
  to authenticated;

revoke all on function public.start_custody_handover(numeric, text, uuid),
  public.confirm_custody_handover(uuid, numeric, text, uuid), public.cancel_custody_handover(uuid, text),
  public.record_expense(jsonb, uuid), public.record_owner_transaction(jsonb, uuid),
  public.create_sales_return(uuid, jsonb, uuid), public.claim_warranty(uuid, jsonb, uuid),
  public.returnable_lines(uuid), public.save_repair_warranty_default(integer), public.set_repair_warranty(uuid, integer),
  public.set_commission_split(uuid, jsonb), public.save_compensation_plan(uuid, jsonb),
  public.pay_commission(uuid, jsonb, uuid), public.commission_summary(), public.staff_names()
  from public, anon, authenticated;
grant execute on function public.start_custody_handover(numeric, text, uuid),
  public.confirm_custody_handover(uuid, numeric, text, uuid), public.cancel_custody_handover(uuid, text),
  public.record_expense(jsonb, uuid), public.record_owner_transaction(jsonb, uuid),
  public.create_sales_return(uuid, jsonb, uuid), public.claim_warranty(uuid, jsonb, uuid),
  public.returnable_lines(uuid), public.save_repair_warranty_default(integer), public.set_repair_warranty(uuid, integer),
  public.set_commission_split(uuid, jsonb), public.save_compensation_plan(uuid, jsonb),
  public.pay_commission(uuid, jsonb, uuid), public.commission_summary(), public.staff_names()
  to authenticated;
