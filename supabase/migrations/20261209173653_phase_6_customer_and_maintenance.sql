-- Phase 6 customer and maintenance management: customer addresses, notes,
-- complaints and requests for unavailable items; workshop jobs and home
-- visits with status history, technician assignments, diagnosis and price
-- approval; spare parts custody tied to the exact stock lots; repair invoices
-- (optionally mixed with products) with deposits, partial payments and
-- customer debt derived from payments; technician cash held as custody.
--
-- ASH decisions (9 December 2026):
-- 1. Technicians work their own assigned jobs on their phones. The cashier can
--    also record diagnosis, parts and updates on a job; the record names the
--    cashier.
-- 2. A price above what the customer was told needs "customer agreed" and a
--    short note from whoever talked to the customer. The increase is logged.
-- 3. Issuing parts and confirming unused returns: inventory.issue_parts
--    (administrator and cashier by default, grantable to a storekeeper).
-- 4. Default workshop and home inspection fees live in the shop settings and
--    fill each new job; they stay editable per job.
-- 5. The cashier may deliver a device with money still owed. The delivery is
--    logged and the balance stays as customer debt.
--
-- Costing: parts leave available stock when issued, from the FIFO lots (or the
-- named serials), and each issued lot is kept on the part. The repair invoice
-- takes the consumed quantity from those same lots, oldest first, and records
-- its cost once. A confirmed unused return goes back to the lot it came from.
--
-- Money: a payment is a deposit (before the invoice), a payment (against an
-- invoice) or a refund (administrator, of an unapplied deposit). An invoice's
-- balance is its total minus the deposits applied to it and its payments.
-- Cash a technician collects lands in their custody account; electronic
-- payments land in the company account. Handing custody over is Phase 7.

-- Settings ----------------------------------------------------------------------

alter table public.shop_settings
  add column workshop_inspection_fee numeric(12, 2) not null default 0 check (workshop_inspection_fee >= 0),
  add column home_inspection_fee numeric(12, 2) not null default 0 check (home_inspection_fee >= 0);

-- Customers -------------------------------------------------------------------

alter table public.customers
  add column notes text check (length(notes) <= 500),
  add column updated_at timestamptz,
  add column updated_by uuid references public.employees (id);
create index customers_updated_by_idx on public.customers (updated_by);

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id),
  label text check (length(btrim(label)) between 1 and 40),
  address text not null check (length(btrim(address)) between 1 and 300),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  created_by uuid references public.employees (id)
);
create index customer_addresses_customer_idx on public.customer_addresses (customer_id);
create index customer_addresses_created_by_idx on public.customer_addresses (created_by);

create sequence public.customer_complaint_seq;
create table public.customer_complaints (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.customer_complaint_seq'),
  customer_id uuid not null references public.customers (id),
  job_id uuid,
  details text not null check (length(btrim(details)) between 1 and 1000),
  status text not null default 'open' check (status in ('open', 'in_progress', 'resolved')),
  resolution text check (length(btrim(resolution)) between 1 and 1000),
  created_by uuid references public.employees (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz,
  resolved_by uuid references public.employees (id),
  resolved_at timestamptz,
  check ((status = 'resolved') = (resolved_at is not null)),
  check (status <> 'resolved' or resolution is not null)
);
create index customer_complaints_customer_idx on public.customer_complaints (customer_id);
create index customer_complaints_status_idx on public.customer_complaints (status, created_at desc);
create index customer_complaints_job_idx on public.customer_complaints (job_id);
create index customer_complaints_created_by_idx on public.customer_complaints (created_by);
create index customer_complaints_resolved_by_idx on public.customer_complaints (resolved_by);

create table public.customer_complaint_events (
  id bigint generated always as identity primary key,
  complaint_id uuid not null references public.customer_complaints (id),
  status text not null,
  note text check (length(note) <= 1000),
  actor_id uuid references public.employees (id),
  occurred_at timestamptz not null default now()
);
create index customer_complaint_events_complaint_idx on public.customer_complaint_events (complaint_id, id);
create index customer_complaint_events_actor_idx on public.customer_complaint_events (actor_id);

-- A customer asks for an item that is not in stock. Nothing is reserved.
create table public.product_requests (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id),
  product_id uuid references public.products (id),
  description text not null check (length(btrim(description)) between 1 and 200),
  quantity numeric(14, 2) not null check (quantity > 0),
  note text check (length(note) <= 500),
  status text not null default 'waiting' check (status in ('waiting', 'done', 'cancelled')),
  created_by uuid references public.employees (id),
  created_at timestamptz not null default now(),
  closed_by uuid references public.employees (id),
  closed_at timestamptz,
  close_note text check (length(close_note) <= 500),
  check ((status = 'waiting') = (closed_at is null))
);
create index product_requests_status_idx on public.product_requests (status, created_at desc);
create index product_requests_customer_idx on public.product_requests (customer_id);
create index product_requests_product_idx on public.product_requests (product_id);
create index product_requests_created_by_idx on public.product_requests (created_by);
create index product_requests_closed_by_idx on public.product_requests (closed_by);

-- Repair jobs -----------------------------------------------------------------

create sequence public.repair_job_seq;
-- One row per workshop job or home visit. A home visit moved to the workshop
-- stays as it was and points at the new workshop job. A reopened job keeps its
-- number and starts a new round; each round has at most one invoice.
create table public.repair_jobs (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.repair_job_seq'),
  kind text not null check (kind in ('workshop', 'home')),
  status text not null,
  customer_id uuid not null references public.customers (id),
  address_id uuid references public.customer_addresses (id),
  address_text text check (length(btrim(address_text)) between 1 and 300),
  device_type text not null check (length(btrim(device_type)) between 1 and 80),
  brand text check (length(btrim(brand)) between 1 and 80),
  model text check (length(btrim(model)) between 1 and 80),
  serial_number text check (length(btrim(serial_number)) between 1 and 80),
  specs text check (length(specs) <= 500),
  problem text not null check (length(btrim(problem)) between 1 and 1000),
  appointment_date date,
  window_start time,
  window_end time,
  expected_date date,
  diagnosis text check (length(diagnosis) <= 2000),
  repair_details text check (length(repair_details) <= 2000),
  labor_charge numeric(12, 2) not null default 0 check (labor_charge >= 0),
  inspection_charge numeric(12, 2) not null default 0 check (inspection_charge >= 0),
  quoted_price numeric(12, 2) check (quoted_price >= 0),
  round smallint not null default 1 check (round >= 1),
  outcome_reason text check (length(btrim(outcome_reason)) between 1 and 500),
  origin_job_id uuid references public.repair_jobs (id),
  transferred_job_id uuid references public.repair_jobs (id),
  main_technician_id uuid references public.employees (id),
  created_by uuid references public.employees (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind = 'workshop' and status in ('received', 'under_repair', 'repaired', 'delivered', 'not_repaired', 'cancelled')
    or kind = 'home' and status in ('booked', 'in_progress', 'completed', 'cancelled')),
  check (kind <> 'home' or (appointment_date is not null and window_start is not null and window_end is not null
    and window_end > window_start and address_text is not null)),
  check (origin_job_id is null or kind = 'workshop'),
  check (transferred_job_id is null or kind = 'home')
);
create index repair_jobs_status_idx on public.repair_jobs (kind, status, created_at desc);
create index repair_jobs_customer_idx on public.repair_jobs (customer_id, created_at desc);
create index repair_jobs_main_technician_idx on public.repair_jobs (main_technician_id);
create index repair_jobs_address_idx on public.repair_jobs (address_id);
create index repair_jobs_origin_idx on public.repair_jobs (origin_job_id);
create index repair_jobs_transferred_idx on public.repair_jobs (transferred_job_id);
create index repair_jobs_created_by_idx on public.repair_jobs (created_by);
create index repair_jobs_appointment_idx on public.repair_jobs (appointment_date) where kind = 'home';

alter table public.customer_complaints add constraint customer_complaints_job_fk
  foreign key (job_id) references public.repair_jobs (id);

-- One main technician and any helpers per job. Ended rows are the history.
create table public.repair_assignments (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.repair_jobs (id),
  technician_id uuid not null references public.employees (id),
  role text not null check (role in ('main', 'helper')),
  status text not null default 'active' check (status in ('active', 'rejected', 'removed')),
  assigned_by uuid references public.employees (id),
  assigned_at timestamptz not null default now(),
  ended_by uuid references public.employees (id),
  ended_at timestamptz,
  end_reason text check (length(btrim(end_reason)) between 1 and 500),
  check ((status = 'active') = (ended_at is null)),
  check (status <> 'rejected' or end_reason is not null)
);
create unique index repair_assignments_one_active on public.repair_assignments (job_id, technician_id)
  where status = 'active';
create unique index repair_assignments_one_main on public.repair_assignments (job_id)
  where status = 'active' and role = 'main';
create index repair_assignments_technician_idx on public.repair_assignments (technician_id, status);
create index repair_assignments_assigned_by_idx on public.repair_assignments (assigned_by);
create index repair_assignments_ended_by_idx on public.repair_assignments (ended_by);

-- Everything that happened to a job: status changes (with from and to),
-- assignments, diagnosis, price approvals, reschedules, parts, payments,
-- invoicing, delivery and reopening. Who and when on every row.
create table public.repair_job_events (
  id bigint generated always as identity primary key,
  job_id uuid not null references public.repair_jobs (id),
  kind text not null check (kind in ('created', 'status', 'assigned', 'unassigned', 'rejected', 'details',
    'price', 'price_increase', 'rescheduled', 'transferred', 'part_requested', 'part_issued', 'part_rejected',
    'part_usage', 'part_returned', 'part_missing_settled', 'deposit', 'payment', 'refund', 'invoiced',
    'delivered', 'delivered_with_debt', 'reopened')),
  from_status text,
  to_status text,
  note text check (length(note) <= 1000),
  detail jsonb not null default '{}',
  operation_id uuid references public.stock_operations (id),
  actor_id uuid references public.employees (id),
  occurred_at timestamptz not null default now()
);
create index repair_job_events_job_idx on public.repair_job_events (job_id, id);
create index repair_job_events_operation_idx on public.repair_job_events (operation_id);
create index repair_job_events_actor_idx on public.repair_job_events (actor_id);

-- Invoices --------------------------------------------------------------------

-- Numbers come from the same company counter as counter sales.
create table public.repair_invoices (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique,
  operation_id uuid not null unique references public.stock_operations (id),
  job_id uuid not null references public.repair_jobs (id),
  job_round smallint not null,
  customer_id uuid not null references public.customers (id),
  customer_name text not null,
  customer_phone text not null,
  cashier_id uuid not null references public.employees (id),
  cashier_name text not null,
  shift_id uuid references public.cash_shifts (id),
  products_total numeric(14, 2) not null check (products_total >= 0),
  repair_gross numeric(14, 2) not null check (repair_gross >= 0),
  discount numeric(14, 2) not null default 0 check (discount >= 0 and discount <= repair_gross),
  repair_total numeric(14, 2) not null check (repair_total = repair_gross - discount),
  total numeric(14, 2) not null check (total = products_total + repair_total),
  cash_tendered numeric(14, 2) not null default 0 check (cash_tendered >= 0),
  change_due numeric(14, 2) not null default 0 check (change_due >= 0 and change_due <= cash_tendered),
  note text check (length(note) <= 500),
  created_at timestamptz not null default now(),
  unique (job_id, job_round)
);
create index repair_invoices_customer_idx on public.repair_invoices (customer_id, created_at desc);
create index repair_invoices_cashier_idx on public.repair_invoices (cashier_id);
create index repair_invoices_shift_idx on public.repair_invoices (shift_id);

create table public.repair_invoice_lines (
  id bigint generated always as identity primary key,
  invoice_id uuid not null references public.repair_invoices (id),
  line_no smallint not null,
  kind text not null check (kind in ('product', 'part', 'labor', 'inspection')),
  description text not null check (length(btrim(description)) between 1 and 160),
  product_id uuid references public.products (id),
  part_id uuid,
  unit_name text,
  quantity numeric(14, 2) not null check (quantity > 0),
  unit_price numeric(12, 2) not null check (unit_price >= 0),
  amount numeric(14, 2) not null check (amount >= 0),
  serials text[] not null default '{}',
  unique (invoice_id, line_no),
  check ((kind in ('product', 'part')) = (product_id is not null)),
  check ((kind = 'part') = (part_id is not null))
);
create index repair_invoice_lines_product_idx on public.repair_invoice_lines (product_id);
create index repair_invoice_lines_part_idx on public.repair_invoice_lines (part_id);

-- Lots and costs behind each product or part line. Restricted to cost readers.
create table public.repair_invoice_costs (
  id bigint generated always as identity primary key,
  line_id bigint not null references public.repair_invoice_lines (id),
  lot_id uuid not null references public.stock_lots (id),
  quantity numeric(14, 2) not null check (quantity > 0),
  unit_cost numeric(14, 4) not null check (unit_cost >= 0)
);
create index repair_invoice_costs_line_idx on public.repair_invoice_costs (line_id);
create index repair_invoice_costs_lot_idx on public.repair_invoice_costs (lot_id);

-- Parts custody ---------------------------------------------------------------

-- One part request, issued to one technician for one job. Quantities are in
-- the item's base unit. consumed + returned + return_pending + damaged +
-- missing never exceed quantity_issued; whatever is left is still with the
-- technician. consumed is frozen once an invoice has costed it.
create table public.repair_parts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.repair_jobs (id),
  technician_id uuid not null references public.employees (id),
  product_id uuid not null references public.products (id),
  status text not null default 'requested' check (status in ('requested', 'issued', 'rejected')),
  quantity_requested numeric(14, 2) not null check (quantity_requested > 0),
  quantity_issued numeric(14, 2) not null default 0 check (quantity_issued >= 0),
  consumed numeric(14, 2) not null default 0 check (consumed >= 0),
  returned numeric(14, 2) not null default 0 check (returned >= 0),
  return_pending numeric(14, 2) not null default 0 check (return_pending >= 0),
  damaged numeric(14, 2) not null default 0 check (damaged >= 0),
  missing numeric(14, 2) not null default 0 check (missing >= 0),
  missing_reason text check (length(btrim(missing_reason)) between 1 and 500),
  missing_settled_at timestamptz,
  missing_settled_by uuid references public.employees (id),
  missing_settlement text check (length(btrim(missing_settlement)) between 1 and 500),
  unit_price numeric(12, 2) check (unit_price >= 0),
  invoice_id uuid references public.repair_invoices (id),
  note text check (length(note) <= 500),
  requested_by uuid references public.employees (id),
  requested_at timestamptz not null default now(),
  issued_by uuid references public.employees (id),
  issued_at timestamptz,
  rejected_reason text check (length(btrim(rejected_reason)) between 1 and 500),
  check (consumed + returned + return_pending + damaged + missing <= quantity_issued),
  check ((status = 'issued') = (issued_at is not null)),
  check (status = 'issued' or quantity_issued = 0),
  check (missing = 0 or missing_reason is not null)
);
create index repair_parts_job_idx on public.repair_parts (job_id);
create index repair_parts_technician_idx on public.repair_parts (technician_id, status);
create index repair_parts_product_idx on public.repair_parts (product_id);
create index repair_parts_invoice_idx on public.repair_parts (invoice_id);
create index repair_parts_requested_by_idx on public.repair_parts (requested_by);
create index repair_parts_issued_by_idx on public.repair_parts (issued_by);
create index repair_parts_settled_by_idx on public.repair_parts (missing_settled_by);
alter table public.repair_invoice_lines add constraint repair_invoice_lines_part_fk
  foreign key (part_id) references public.repair_parts (id);

-- The exact lots (and costs) each issued part came from.
create table public.repair_part_lots (
  id bigint generated always as identity primary key,
  part_id uuid not null references public.repair_parts (id),
  lot_id uuid not null references public.stock_lots (id),
  quantity numeric(14, 2) not null check (quantity > 0),
  unit_cost numeric(14, 4) not null check (unit_cost >= 0),
  consumed numeric(14, 2) not null default 0 check (consumed >= 0),
  returned numeric(14, 2) not null default 0 check (returned >= 0),
  check (consumed + returned <= quantity)
);
create index repair_part_lots_part_idx on public.repair_part_lots (part_id);
create index repair_part_lots_lot_idx on public.repair_part_lots (lot_id);

-- Payments --------------------------------------------------------------------

alter table public.fund_movements drop constraint fund_movements_kind_check;
alter table public.fund_movements add constraint fund_movements_kind_check check (kind in (
  'supplier_payment', 'supplier_refund', 'owner_deposit', 'sale_payment', 'sale_reversal', 'cash_count_adjustment',
  'repair_deposit', 'repair_payment', 'repair_refund'));
alter table public.fund_movements drop constraint fund_movements_account_check;
alter table public.fund_movements add constraint fund_movements_account_check
  check (account in ('cash', 'bank_transfer', 'instapay', 'wallet', 'custody'));
alter table public.fund_movements add column custodian_id uuid references public.employees (id);
alter table public.fund_movements add constraint fund_movements_custodian_check
  check ((account = 'custody') = (custodian_id is not null));
create index fund_movements_custodian_idx on public.fund_movements (custodian_id) where custodian_id is not null;

-- deposit: before the invoice, linked to the job; applied_invoice_id is set
-- when the invoice uses it. payment: against an invoice. refund: money given
-- back from an unapplied deposit, decided by the administrator.
create table public.repair_payments (
  id uuid primary key default gen_random_uuid(),
  operation_id uuid not null references public.stock_operations (id),
  job_id uuid not null references public.repair_jobs (id),
  kind text not null check (kind in ('deposit', 'payment', 'refund')),
  invoice_id uuid references public.repair_invoices (id),
  applied_invoice_id uuid references public.repair_invoices (id),
  method text not null check (method in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer')),
  account text not null check (account in ('cash', 'bank_transfer', 'instapay', 'wallet', 'custody')),
  custodian_id uuid references public.employees (id),
  amount numeric(14, 2) not null check (amount > 0),
  reference text check (length(btrim(reference)) between 1 and 80),
  note text check (length(note) <= 500),
  collected_by uuid references public.employees (id),
  shift_id uuid references public.cash_shifts (id),
  created_at timestamptz not null default now(),
  check ((account = 'custody') = (custodian_id is not null)),
  check ((kind = 'payment') = (invoice_id is not null)),
  check (kind <> 'payment' or applied_invoice_id is null),
  check (kind <> 'refund' or account <> 'custody')
);
create index repair_payments_job_idx on public.repair_payments (job_id);
create index repair_payments_invoice_idx on public.repair_payments (invoice_id);
create index repair_payments_applied_idx on public.repair_payments (applied_invoice_id);
create index repair_payments_operation_idx on public.repair_payments (operation_id);
create index repair_payments_custodian_idx on public.repair_payments (custodian_id);
create index repair_payments_collected_by_idx on public.repair_payments (collected_by);
create index repair_payments_shift_idx on public.repair_payments (shift_id);

-- Balances are always derived from payments. Row security of the caller applies.
create view public.repair_invoice_balances with (security_invoker = true) as
  select invoice.id as invoice_id, invoice.job_id, invoice.customer_id, invoice.number, invoice.total,
    invoice.products_total, invoice.repair_total, invoice.created_at,
    paid.amount as paid,
    invoice.total - paid.amount as balance
  from public.repair_invoices as invoice
  cross join lateral (
    select coalesce(sum(case when payment.kind = 'refund' then -payment.amount else payment.amount end), 0) as amount
    from public.repair_payments as payment
    where payment.invoice_id = invoice.id or payment.applied_invoice_id = invoice.id
  ) as paid;

-- Helpers -----------------------------------------------------------------------

create function ash_private.is_assigned(target_job uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists (select from public.repair_assignments
    where job_id = target_job and technician_id = (select auth.uid()) and status = 'active');
$$;

create function ash_private.can_read_job(target_job uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select ash_private.has_permission('repairs.read_all')
    or ash_private.has_permission('repairs.read_assigned') and ash_private.is_assigned(target_job);
$$;

-- Diagnosis, status and parts: the assigned technician, or the cashier on
-- their behalf (ASH decision 1).
create function ash_private.can_work_job(target_job uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select ash_private.has_permission('repairs.intake')
    or ash_private.has_permission('repairs.update_assigned') and ash_private.is_assigned(target_job);
$$;

create function ash_private.can_collect_job(target_job uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select ash_private.has_permission('finance.collect')
    or ash_private.has_permission('finance.collect_assigned') and ash_private.is_assigned(target_job);
$$;

create function ash_private.lock_job(target_job uuid)
returns public.repair_jobs language plpgsql security definer set search_path = ''
as $$
declare job public.repair_jobs;
begin
  select * into job from public.repair_jobs where id = target_job for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  return job;
end;
$$;

create function ash_private.log_job(target_job uuid, event_kind text, from_s text, to_s text, event_note text,
  event_detail jsonb, operation uuid)
returns void language sql security definer set search_path = ''
as $$
  insert into public.repair_job_events (job_id, kind, from_status, to_status, note, detail, operation_id, actor_id)
  values (target_job, event_kind, from_s, to_s, event_note, coalesce(event_detail, '{}'), operation, auth.uid());
$$;

-- The job and the home visit it came from, when that visit has no invoice of
-- its own: their parts, deposits and refunds are billed together.
create function ash_private.job_family(target_job uuid)
returns uuid[] language sql stable security definer set search_path = ''
as $$
  select array[job.id] || coalesce((select array_agg(origin.id) from public.repair_jobs as origin
      where origin.id = job.origin_job_id and origin.transferred_job_id = job.id
        and not exists (select from public.repair_invoices where job_id = origin.id)), '{}')
  from public.repair_jobs as job where job.id = target_job;
$$;

-- Status changes a person may make directly. Delivery, home completion,
-- transfer and reopening have their own commands.
create function ash_private.job_transition_allowed(job_kind text, from_status text, to_status text)
returns boolean language sql immutable set search_path = ''
as $$
  select case job_kind
    when 'workshop' then (from_status, to_status) in (
      ('received', 'under_repair'), ('received', 'not_repaired'), ('received', 'cancelled'),
      ('under_repair', 'repaired'), ('under_repair', 'not_repaired'), ('under_repair', 'cancelled'),
      ('repaired', 'under_repair'), ('not_repaired', 'under_repair'))
    when 'home' then (from_status, to_status) in (
      ('booked', 'in_progress'), ('booked', 'cancelled'), ('in_progress', 'cancelled'))
    else false end;
$$;

create function ash_private.job_invoice(job public.repair_jobs)
returns uuid language sql stable security definer set search_path = ''
as $$ select id from public.repair_invoices where job_id = job.id and job_round = job.round; $$;

-- Net deposits not yet used by an invoice, across the job family.
create function ash_private.unapplied_deposits(family uuid[])
returns numeric language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(case kind when 'refund' then -amount else amount end), 0)
  from public.repair_payments
  where job_id = any (family) and kind in ('deposit', 'refund') and applied_invoice_id is null;
$$;

-- The current estimate: labor, inspection and consumed parts not yet invoiced.
create function ash_private.job_estimate(job public.repair_jobs)
returns numeric language sql stable security definer set search_path = ''
as $$
  select job.labor_charge + job.inspection_charge + coalesce((
    select sum(round(part.consumed * coalesce(part.unit_price, 0), 2)) from public.repair_parts as part
    where part.job_id = any (ash_private.job_family(job.id)) and part.invoice_id is null and part.status = 'issued'), 0);
$$;

-- Where a collected payment lands. A cashier's money goes to the company
-- accounts (card to the bank). Cash a technician collects stays with them.
create function ash_private.post_repair_money(operation uuid, job public.repair_jobs, payment_kind text,
  pay_method text, pay_amount numeric, pay_reference text, pay_note text, invoice uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  target_account text := ash_private.payment_account(pay_method);
  holder uuid;
  shift uuid := ash_private.open_shift_id(auth.uid());
  saved uuid;
begin
  if pay_method is null or pay_method not in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer') then
    raise exception 'ASH:invalid_payment' using errcode = 'P0001';
  end if;
  if pay_amount is null or pay_amount <= 0 then raise exception 'ASH:invalid_amount' using errcode = 'P0001'; end if;
  if payment_kind <> 'refund' and pay_method = 'cash' and not ash_private.has_permission('finance.collect') then
    target_account := 'custody';
    holder := auth.uid();
  end if;
  insert into public.repair_payments (operation_id, job_id, kind, invoice_id, method, account, custodian_id, amount,
    reference, note, collected_by, shift_id)
  values (operation, job.id, payment_kind, case when payment_kind = 'payment' then invoice end, pay_method,
    target_account, holder, pay_amount, ash_private.clean_text(pay_reference), ash_private.clean_note(pay_note),
    auth.uid(), shift)
  returning id into saved;
  insert into public.fund_movements (operation_id, account, kind, amount, document_type, document_id, actor_id, note,
    shift_id, custodian_id)
  values (operation, target_account, 'repair_' || payment_kind,
    case when payment_kind = 'refund' then -pay_amount else pay_amount end,
    'repair_job', job.id, auth.uid(), 'صيانة ' || job.number, shift, holder);
  perform ash_private.log_job(job.id, payment_kind, null, null, ash_private.clean_note(pay_note),
    jsonb_build_object('amount', pay_amount, 'method', pay_method, 'account', target_account, 'invoice', invoice),
    operation);
  return saved;
end;
$$;

-- Settings ----------------------------------------------------------------------

create function ash_private.save_maintenance_settings(workshop_fee numeric, home_fee numeric)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform ash_private.require_permission('finance.manage');
  if workshop_fee is null or home_fee is null or workshop_fee < 0 or home_fee < 0
    or workshop_fee <> round(workshop_fee, 2) or home_fee <> round(home_fee, 2)
    or workshop_fee > 9999999 or home_fee > 9999999 then
    raise exception 'ASH:invalid_amount' using errcode = 'P0001';
  end if;
  update public.shop_settings set workshop_inspection_fee = workshop_fee, home_inspection_fee = home_fee,
    updated_at = now(), updated_by = auth.uid()
  where id = 1;
end;
$$;

-- Customers ---------------------------------------------------------------------

create function ash_private.clean_phone(value text)
returns text language plpgsql immutable set search_path = ''
as $$
declare phone text := nullif(regexp_replace(coalesce(value, ''), '[\s-]', '', 'g'), '');
begin
  if phone is null or phone !~ '^\+?[0-9]{6,15}$' then
    raise exception 'ASH:invalid_phone' using errcode = 'P0001';
  end if;
  return phone;
end;
$$;

create function ash_private.require_customer_editor()
returns void language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (ash_private.has_permission('customers.manage') or ash_private.has_permission('sales.checkout')
      or ash_private.has_permission('repairs.intake')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
end;
$$;

-- A duplicate phone is allowed; the screen warns before saving.
create or replace function ash_private.save_customer(payload jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare saved uuid;
begin
  perform ash_private.require_customer_editor();
  if jsonb_typeof(payload) is distinct from 'object' or ash_private.clean_text(payload ->> 'name') is null then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  insert into public.customers (name, phone, notes, created_by)
  values (ash_private.clean_text(payload ->> 'name'), ash_private.clean_phone(payload ->> 'phone'),
    ash_private.clean_note(payload ->> 'notes'), auth.uid())
  returning id into saved;
  if ash_private.clean_text(payload ->> 'address') is not null then
    insert into public.customer_addresses (customer_id, label, address, created_by)
    values (saved, ash_private.clean_text(payload ->> 'address_label'), ash_private.clean_text(payload ->> 'address'),
      auth.uid());
  end if;
  return saved;
exception when check_violation then
  raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

create function ash_private.update_customer(target uuid, payload jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform ash_private.require_customer_editor();
  if jsonb_typeof(payload) is distinct from 'object' or ash_private.clean_text(payload ->> 'name') is null then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  update public.customers set name = ash_private.clean_text(payload ->> 'name'),
    phone = ash_private.clean_phone(payload ->> 'phone'), notes = ash_private.clean_note(payload ->> 'notes'),
    updated_at = now(), updated_by = auth.uid()
  where id = target;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
exception when check_violation then
  raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

create function ash_private.add_customer_address(target uuid, address_label text, address_text text)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare saved uuid;
begin
  perform ash_private.require_customer_editor();
  if ash_private.clean_text(address_text) is null then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if not exists (select from public.customers where id = target) then
    raise exception 'ASH:not_found' using errcode = 'P0001';
  end if;
  insert into public.customer_addresses (customer_id, label, address, created_by)
  values (target, ash_private.clean_text(address_label), ash_private.clean_text(address_text), auth.uid())
  returning id into saved;
  return saved;
exception when check_violation then
  raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

create function ash_private.archive_customer_address(target uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform ash_private.require_customer_editor();
  update public.customer_addresses set active = false where id = target;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
end;
$$;

-- Complaints and product requests --------------------------------------------------

create function ash_private.create_complaint(payload jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare saved uuid;
begin
  perform ash_private.require_customer_editor();
  if jsonb_typeof(payload) is distinct from 'object' or ash_private.clean_text(payload ->> 'details') is null then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  insert into public.customer_complaints (customer_id, job_id, details, created_by)
  values ((payload ->> 'customer_id')::uuid, nullif(payload ->> 'job_id', '')::uuid,
    ash_private.clean_text(payload ->> 'details'), auth.uid())
  returning id into saved;
  insert into public.customer_complaint_events (complaint_id, status, note, actor_id)
  values (saved, 'open', null, auth.uid());
  return saved;
exception
  when check_violation or invalid_text_representation or not_null_violation then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  when foreign_key_violation then raise exception 'ASH:not_found' using errcode = 'P0001';
end;
$$;

create function ash_private.update_complaint(target uuid, new_status text, note text)
returns void language plpgsql security definer set search_path = ''
as $$
declare complaint public.customer_complaints;
begin
  perform ash_private.require_customer_editor();
  if new_status not in ('open', 'in_progress', 'resolved') then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if new_status = 'resolved' and ash_private.clean_note(note) is null then
    raise exception 'ASH:note_required' using errcode = 'P0001';
  end if;
  select * into complaint from public.customer_complaints where id = target for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  update public.customer_complaints set status = new_status, updated_at = now(),
    resolution = case when new_status = 'resolved' then ash_private.clean_note(note) else resolution end,
    resolved_at = case when new_status = 'resolved' then now() end,
    resolved_by = case when new_status = 'resolved' then auth.uid() end
  where id = target;
  insert into public.customer_complaint_events (complaint_id, status, note, actor_id)
  values (target, new_status, ash_private.clean_note(note), auth.uid());
end;
$$;

create function ash_private.save_product_request(payload jsonb)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  saved uuid;
  item uuid := nullif(payload ->> 'product_id', '')::uuid;
  wanted numeric := (payload ->> 'quantity')::numeric;
  label text := ash_private.clean_text(payload ->> 'description');
begin
  perform ash_private.require_customer_editor();
  if wanted is null or wanted <= 0 or wanted <> round(wanted, 2) or wanted > 999999 then
    raise exception 'ASH:invalid_quantity' using errcode = 'P0001';
  end if;
  if item is not null and label is null then
    select name || coalesce(' ' || variant_label, '') into label from public.products where id = item;
  end if;
  if label is null then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  insert into public.product_requests (customer_id, product_id, description, quantity, note, created_by)
  values ((payload ->> 'customer_id')::uuid, item, left(label, 200), wanted, ash_private.clean_note(payload ->> 'note'),
    auth.uid())
  returning id into saved;
  return saved;
exception
  when check_violation or invalid_text_representation or not_null_violation then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  when foreign_key_violation then raise exception 'ASH:not_found' using errcode = 'P0001';
end;
$$;

create function ash_private.close_product_request(target uuid, outcome text, closing_note text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform ash_private.require_customer_editor();
  if outcome not in ('done', 'cancelled') then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  update public.product_requests set status = outcome, closed_at = now(), closed_by = auth.uid(),
    close_note = ash_private.clean_note(closing_note)
  where id = target and status = 'waiting';
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
end;
$$;

-- Jobs ----------------------------------------------------------------------------

-- payload: {kind, customer_id, address_id | address, device_type, brand, model,
--   serial_number, specs, problem, appointment_date, window_start, window_end,
--   expected_date, quoted_price, inspection_charge, technician_id}
create function ash_private.create_repair_job(payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job_kind text := payload ->> 'kind';
  settings public.shop_settings;
  chosen public.customer_addresses;
  typed_address text := ash_private.clean_text(payload ->> 'address');
  saved uuid;
  technician uuid := nullif(payload ->> 'technician_id', '')::uuid;
begin
  perform ash_private.require_permission('repairs.intake');
  if jsonb_typeof(payload) is distinct from 'object' or job_kind is null or job_kind not in ('workshop', 'home') then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('repair_create', key, payload);
  if replay then return (select job_id from public.repair_job_events where operation_id = operation and kind = 'created'); end if;
  if not exists (select from public.customers where id = (payload ->> 'customer_id')::uuid) then
    raise exception 'ASH:customer_not_found' using errcode = 'P0001';
  end if;
  if job_kind = 'home' then
    if nullif(payload ->> 'address_id', '') is not null then
      select * into chosen from public.customer_addresses
        where id = (payload ->> 'address_id')::uuid and customer_id = (payload ->> 'customer_id')::uuid;
      if not found then raise exception 'ASH:invalid_address' using errcode = 'P0001'; end if;
    elsif typed_address is not null then
      insert into public.customer_addresses (customer_id, address, created_by)
      values ((payload ->> 'customer_id')::uuid, typed_address, auth.uid())
      returning * into chosen;
    else
      raise exception 'ASH:address_required' using errcode = 'P0001';
    end if;
    if nullif(payload ->> 'appointment_date', '') is null or nullif(payload ->> 'window_start', '') is null
      or nullif(payload ->> 'window_end', '') is null then
      raise exception 'ASH:appointment_required' using errcode = 'P0001';
    end if;
    if (payload ->> 'window_end')::time <= (payload ->> 'window_start')::time then
      raise exception 'ASH:invalid_window' using errcode = 'P0001';
    end if;
  end if;
  select * into settings from public.shop_settings where id = 1;
  insert into public.repair_jobs (kind, status, customer_id, address_id, address_text, device_type, brand, model,
    serial_number, specs, problem, appointment_date, window_start, window_end, expected_date, quoted_price,
    inspection_charge, created_by)
  values (job_kind, case job_kind when 'home' then 'booked' else 'received' end,
    (payload ->> 'customer_id')::uuid, chosen.id, chosen.address,
    ash_private.clean_text(payload ->> 'device_type'), ash_private.clean_text(payload ->> 'brand'),
    ash_private.clean_text(payload ->> 'model'), ash_private.clean_text(payload ->> 'serial_number'),
    ash_private.clean_note(payload ->> 'specs'), ash_private.clean_text(payload ->> 'problem'),
    case when job_kind = 'home' then (payload ->> 'appointment_date')::date end,
    case when job_kind = 'home' then (payload ->> 'window_start')::time end,
    case when job_kind = 'home' then (payload ->> 'window_end')::time end,
    nullif(payload ->> 'expected_date', '')::date,
    case when nullif(payload ->> 'quoted_price', '') is not null then ash_private.money(payload ->> 'quoted_price') end,
    case when nullif(payload ->> 'inspection_charge', '') is not null then ash_private.money(payload ->> 'inspection_charge')
      when job_kind = 'home' then settings.home_inspection_fee else settings.workshop_inspection_fee end,
    auth.uid())
  returning id into saved;
  perform ash_private.log_job(saved, 'created', null, case job_kind when 'home' then 'booked' else 'received' end,
    null, '{}', operation);
  if technician is not null then
    perform ash_private.put_assignment(saved, technician, 'main', operation);
  end if;
  return saved;
exception
  when check_violation or not_null_violation then raise exception 'ASH:invalid' using errcode = 'P0001';
  when invalid_text_representation or invalid_datetime_format or datetime_field_overflow then
    raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- Device details, diagnosis and repair notes.
create function ash_private.update_repair_job(target uuid, payload jsonb)
returns void language plpgsql security definer set search_path = ''
as $$
declare job public.repair_jobs;
begin
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if not ash_private.can_work_job(target) then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  job := ash_private.lock_job(target);
  if job.status in ('delivered', 'cancelled', 'completed') then raise exception 'ASH:job_closed' using errcode = 'P0001'; end if;
  update public.repair_jobs set
    device_type = coalesce(ash_private.clean_text(payload ->> 'device_type'), device_type),
    brand = case when payload ? 'brand' then ash_private.clean_text(payload ->> 'brand') else brand end,
    model = case when payload ? 'model' then ash_private.clean_text(payload ->> 'model') else model end,
    serial_number = case when payload ? 'serial_number' then ash_private.clean_text(payload ->> 'serial_number') else serial_number end,
    specs = case when payload ? 'specs' then ash_private.clean_note(payload ->> 'specs') else specs end,
    diagnosis = case when payload ? 'diagnosis' then nullif(btrim(payload ->> 'diagnosis'), '') else diagnosis end,
    repair_details = case when payload ? 'repair_details' then nullif(btrim(payload ->> 'repair_details'), '') else repair_details end,
    expected_date = case when payload ? 'expected_date' then nullif(payload ->> 'expected_date', '')::date else expected_date end,
    updated_at = now()
  where id = target;
  perform ash_private.log_job(target, 'details', null, null, null,
    payload, null);
exception
  when check_violation then raise exception 'ASH:invalid' using errcode = 'P0001';
  when invalid_text_representation or invalid_datetime_format then raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

create function ash_private.set_repair_status(target uuid, new_status text, note text, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
  clean text := ash_private.clean_note(note);
begin
  select * into operation, replay from ash_private.begin_operation('repair_status', key,
    jsonb_build_object('job', target, 'status', new_status, 'note', note));
  if replay then return; end if;
  if not ash_private.can_work_job(target) then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  job := ash_private.lock_job(target);
  if not ash_private.job_transition_allowed(job.kind, job.status, new_status) then
    raise exception 'ASH:invalid_transition' using errcode = 'P0001';
  end if;
  if new_status = 'cancelled' and not (ash_private.has_permission('repairs.intake')
      or ash_private.has_permission('repairs.assign')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if new_status in ('cancelled', 'not_repaired') and clean is null then
    raise exception 'ASH:reason_required' using errcode = 'P0001';
  end if;
  if ash_private.job_invoice(job) is not null then raise exception 'ASH:job_invoiced' using errcode = 'P0001'; end if;
  update public.repair_jobs set status = new_status, updated_at = now(),
    outcome_reason = case when new_status in ('cancelled', 'not_repaired') then clean
      when new_status = 'under_repair' then null else outcome_reason end
  where id = target;
  perform ash_private.log_job(target, 'status', job.status, new_status, clean, '{}', operation);
end;
$$;

create function ash_private.reschedule_home_visit(target uuid, new_date date, new_start time, new_end time,
  reason text, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
begin
  if not (ash_private.has_permission('repairs.intake') or ash_private.has_permission('repairs.assign')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if ash_private.clean_note(reason) is null then raise exception 'ASH:reason_required' using errcode = 'P0001'; end if;
  if new_date is null or new_start is null or new_end is null or new_end <= new_start then
    raise exception 'ASH:invalid_window' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('repair_reschedule', key,
    jsonb_build_object('job', target, 'date', new_date, 'start', new_start, 'end', new_end, 'reason', reason));
  if replay then return; end if;
  job := ash_private.lock_job(target);
  if job.kind <> 'home' or job.status not in ('booked', 'in_progress') then
    raise exception 'ASH:invalid_transition' using errcode = 'P0001';
  end if;
  update public.repair_jobs set appointment_date = new_date, window_start = new_start, window_end = new_end,
    updated_at = now()
  where id = target;
  perform ash_private.log_job(target, 'rescheduled', null, null, ash_private.clean_note(reason),
    jsonb_build_object('from', jsonb_build_object('date', job.appointment_date, 'start', job.window_start,
      'end', job.window_end), 'to', jsonb_build_object('date', new_date, 'start', new_start, 'end', new_end)),
    operation);
end;
$$;

-- The home visit stays (completed, pointing at the workshop job) with its
-- history, parts and deposits; the workshop job bills them unless the visit
-- already has its own invoice.
create function ash_private.transfer_to_workshop(target uuid, note text, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
  saved uuid;
  assignment record;
begin
  if not ash_private.can_work_job(target) then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  select * into operation, replay from ash_private.begin_operation('repair_transfer', key,
    jsonb_build_object('job', target, 'note', note));
  if replay then return (select transferred_job_id from public.repair_jobs where id = target); end if;
  job := ash_private.lock_job(target);
  if job.kind <> 'home' or job.status not in ('booked', 'in_progress') then
    raise exception 'ASH:invalid_transition' using errcode = 'P0001';
  end if;
  if ash_private.job_invoice(job) is not null then raise exception 'ASH:job_invoiced' using errcode = 'P0001'; end if;
  insert into public.repair_jobs (kind, status, customer_id, address_id, address_text, device_type, brand, model,
    serial_number, specs, problem, diagnosis, repair_details, labor_charge, inspection_charge, quoted_price,
    origin_job_id, main_technician_id, created_by)
  values ('workshop', 'received', job.customer_id, job.address_id, job.address_text, job.device_type, job.brand,
    job.model, job.serial_number, job.specs, job.problem, job.diagnosis, job.repair_details, job.labor_charge,
    job.inspection_charge, job.quoted_price, job.id, job.main_technician_id, auth.uid())
  returning id into saved;
  for assignment in select * from public.repair_assignments where job_id = job.id and status = 'active' loop
    insert into public.repair_assignments (job_id, technician_id, role, assigned_by)
    values (saved, assignment.technician_id, assignment.role, auth.uid());
  end loop;
  -- The workshop job carries the charges; the visit's own become zero so
  -- nothing is billed twice.
  update public.repair_jobs set status = 'completed', transferred_job_id = saved, labor_charge = 0,
    inspection_charge = 0, updated_at = now()
  where id = job.id;
  perform ash_private.log_job(job.id, 'transferred', job.status, 'completed', ash_private.clean_note(note),
    jsonb_build_object('workshop_job', saved), operation);
  perform ash_private.log_job(saved, 'created', null, 'received', ash_private.clean_note(note),
    jsonb_build_object('from_home_job', job.id, 'from_number', job.number), operation);
  return saved;
end;
$$;

-- Assignments -------------------------------------------------------------------

-- A new main technician replaces the current one; the old row is kept.
create function ash_private.put_assignment(target uuid, technician uuid, assignment_role text, operation uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare previous public.repair_assignments;
begin
  if assignment_role not in ('main', 'helper') then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if not exists (select from public.employees where id = technician and active and role = 'technician') then
    raise exception 'ASH:invalid_technician' using errcode = 'P0001';
  end if;
  select * into previous from public.repair_assignments
    where job_id = target and technician_id = technician and status = 'active';
  if found and previous.role = assignment_role then return; end if;
  if found then
    update public.repair_assignments set status = 'removed', ended_at = now(), ended_by = auth.uid(),
      end_reason = 'تغيير الدور'
    where id = previous.id;
  end if;
  if assignment_role = 'main' then
    update public.repair_assignments set status = 'removed', ended_at = now(), ended_by = auth.uid(),
      end_reason = 'فني رئيسي جديد'
    where job_id = target and role = 'main' and status = 'active';
    update public.repair_jobs set main_technician_id = technician, updated_at = now() where id = target;
  elsif (select main_technician_id from public.repair_jobs where id = target) = technician then
    update public.repair_jobs set main_technician_id = null, updated_at = now() where id = target;
  end if;
  insert into public.repair_assignments (job_id, technician_id, role, assigned_by)
  values (target, technician, assignment_role, auth.uid());
  perform ash_private.log_job(target, 'assigned', null, null, null,
    jsonb_build_object('technician', technician, 'role', assignment_role,
      'name', (select display_name from public.employees where id = technician)), operation);
end;
$$;

create function ash_private.assign_technician(target uuid, technician uuid, assignment_role text, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
begin
  perform ash_private.require_permission('repairs.assign');
  select * into operation, replay from ash_private.begin_operation('repair_assign', key,
    jsonb_build_object('job', target, 'technician', technician, 'role', assignment_role));
  if replay then return; end if;
  job := ash_private.lock_job(target);
  if job.status in ('delivered', 'cancelled', 'completed') then raise exception 'ASH:job_closed' using errcode = 'P0001'; end if;
  perform ash_private.put_assignment(target, technician, assignment_role, operation);
end;
$$;

create function ash_private.remove_technician(target uuid, technician uuid, reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  perform ash_private.require_permission('repairs.assign');
  perform ash_private.lock_job(target);
  update public.repair_assignments set status = 'removed', ended_at = now(), ended_by = auth.uid(),
    end_reason = coalesce(ash_private.clean_note(reason), 'إلغاء التكليف')
  where job_id = target and technician_id = technician and status = 'active';
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  update public.repair_jobs set main_technician_id = null, updated_at = now()
    where id = target and main_technician_id = technician;
  perform ash_private.log_job(target, 'unassigned', null, null, ash_private.clean_note(reason),
    jsonb_build_object('technician', technician,
      'name', (select display_name from public.employees where id = technician)), null);
end;
$$;

-- The technician turns the job down with a reason. The cashier reassigns it.
create function ash_private.reject_assignment(target uuid, reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if ash_private.clean_note(reason) is null then raise exception 'ASH:reason_required' using errcode = 'P0001'; end if;
  perform ash_private.lock_job(target);
  update public.repair_assignments set status = 'rejected', ended_at = now(), ended_by = auth.uid(),
    end_reason = ash_private.clean_note(reason)
  where job_id = target and technician_id = auth.uid() and status = 'active';
  if not found then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  update public.repair_jobs set main_technician_id = null, updated_at = now()
    where id = target and main_technician_id = auth.uid();
  perform ash_private.log_job(target, 'rejected', null, null, ash_private.clean_note(reason),
    jsonb_build_object('technician', auth.uid(),
      'name', (select display_name from public.employees where id = auth.uid())), null);
end;
$$;

-- Price -------------------------------------------------------------------------

-- Records the job's charges and the price told to the customer. A price above
-- what the customer was told needs their agreement and a note (decision 2).
create function ash_private.check_price_increase(job public.repair_jobs, new_price numeric, agreed boolean,
  note text, operation uuid)
returns numeric language plpgsql security definer set search_path = ''
as $$
begin
  if job.quoted_price is null or new_price <= job.quoted_price then return new_price; end if;
  if not coalesce(agreed, false) or ash_private.clean_note(note) is null then
    raise exception 'ASH:needs_customer_approval' using errcode = 'P0001';
  end if;
  perform ash_private.log_job(job.id, 'price_increase', null, null, ash_private.clean_note(note),
    jsonb_build_object('from', job.quoted_price, 'to', new_price), operation);
  return new_price;
end;
$$;

-- payload: {labor_charge, inspection_charge, quoted_price, customer_agreed, note}
create function ash_private.save_repair_price(target uuid, payload jsonb, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
  quote numeric;
  estimate numeric;
begin
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if not ash_private.can_work_job(target) then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  select * into operation, replay from ash_private.begin_operation('repair_price', key,
    jsonb_build_object('job', target, 'payload', payload));
  if replay then return; end if;
  job := ash_private.lock_job(target);
  if job.status in ('delivered', 'cancelled', 'completed') then raise exception 'ASH:job_closed' using errcode = 'P0001'; end if;
  if ash_private.job_invoice(job) is not null then raise exception 'ASH:job_invoiced' using errcode = 'P0001'; end if;
  update public.repair_jobs set
    labor_charge = case when payload ? 'labor_charge' then ash_private.money(payload ->> 'labor_charge') else labor_charge end,
    inspection_charge = case when payload ? 'inspection_charge' then ash_private.money(payload ->> 'inspection_charge')
      else inspection_charge end
  where id = target returning * into job;
  estimate := ash_private.job_estimate(job);
  quote := case when nullif(payload ->> 'quoted_price', '') is not null
    then ash_private.money(payload ->> 'quoted_price') else job.quoted_price end;
  -- Raising the told price, or an estimate above it, is an increase.
  quote := greatest(quote, case when job.quoted_price is not null then estimate end);
  job.quoted_price := ash_private.check_price_increase(job, quote,
    (payload ->> 'customer_agreed')::boolean, payload ->> 'note', operation);
  update public.repair_jobs set quoted_price = job.quoted_price, updated_at = now() where id = target;
  perform ash_private.log_job(target, 'price', null, null, null,
    jsonb_build_object('labor', job.labor_charge, 'inspection', job.inspection_charge, 'quoted', job.quoted_price,
      'estimate', estimate), operation);
exception when invalid_text_representation then
  raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- Parts -------------------------------------------------------------------------

create function ash_private.retail_price(item uuid)
returns numeric language sql stable security definer set search_path = ''
as $$
  select price.price from public.product_prices as price
  join public.price_lists as list on list.id = price.price_list_id and list.code = 'retail'
  where price.product_id = item;
$$;

-- A technician asks for parts for themself; the cashier can ask on a
-- technician's behalf. payload: {product_id, unit_id, quantity, technician_id, note}
create function ash_private.request_repair_part(target uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
  item public.products;
  holder uuid := coalesce(nullif(payload ->> 'technician_id', '')::uuid, auth.uid());
  base numeric;
  saved uuid;
begin
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if not (ash_private.has_permission('repairs.intake') or ash_private.has_permission('inventory.issue_parts')
      or ash_private.has_permission('inventory.request_parts') and ash_private.is_assigned(target)
        and holder = auth.uid()) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  select * into operation, replay from ash_private.begin_operation('repair_part_request', key,
    jsonb_build_object('job', target, 'payload', payload));
  if replay then return (select (detail ->> 'part')::uuid from public.repair_job_events
    where operation_id = operation and kind = 'part_requested'); end if;
  job := ash_private.lock_job(target);
  if job.status in ('delivered', 'cancelled', 'completed') then raise exception 'ASH:job_closed' using errcode = 'P0001'; end if;
  if not exists (select from public.repair_assignments where job_id = target and technician_id = holder
      and status = 'active') then
    raise exception 'ASH:not_assigned' using errcode = 'P0001';
  end if;
  select * into item from public.products where id = (payload ->> 'product_id')::uuid;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if not item.active then raise exception 'ASH:product_inactive' using errcode = 'P0001'; end if;
  base := ash_private.base_quantity(item, nullif(payload ->> 'unit_id', '')::smallint, (payload ->> 'quantity')::numeric);
  insert into public.repair_parts (job_id, technician_id, product_id, quantity_requested, unit_price, note, requested_by)
  values (target, holder, item.id, base, ash_private.retail_price(item.id), ash_private.clean_note(payload ->> 'note'),
    auth.uid())
  returning id into saved;
  perform ash_private.log_job(target, 'part_requested', null, null, ash_private.clean_note(payload ->> 'note'),
    jsonb_build_object('part', saved, 'product', item.name || coalesce(' ' || item.variant_label, ''),
      'quantity', base, 'technician', holder), operation);
  return saved;
exception when invalid_text_representation then
  raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- Issues a requested part: stock leaves its FIFO lots (or the named serials)
-- now, and the lots stay on the part for costing and returns.
create function ash_private.issue_repair_part(target_part uuid, serials text[], key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  part public.repair_parts;
  job public.repair_jobs;
  item public.products;
  portion record;
begin
  perform ash_private.require_permission('inventory.issue_parts');
  select * into operation, replay from ash_private.begin_operation('repair_part_issue', key,
    jsonb_build_object('part', target_part, 'serials', serials));
  if replay then return; end if;
  select * into part from public.repair_parts where id = target_part;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  job := ash_private.lock_job(part.job_id);
  item := ash_private.lock_product(part.product_id);
  select * into part from public.repair_parts where id = target_part for update;
  if part.status <> 'requested' then raise exception 'ASH:part_not_requested' using errcode = 'P0001'; end if;
  if job.status in ('delivered', 'cancelled', 'completed') then raise exception 'ASH:job_closed' using errcode = 'P0001'; end if;
  for portion in select * from ash_private.take_stock(operation, item, part.quantity_requested, 'custody_issue',
      'available', null, coalesce(serials, '{}'), null, 'صيانة ' || job.number, null, 'repair_part', part.id) loop
    insert into public.repair_part_lots (part_id, lot_id, quantity, unit_cost)
    values (part.id, portion.lot_id, portion.quantity, portion.unit_cost);
  end loop;
  update public.repair_parts set status = 'issued', quantity_issued = part.quantity_requested, issued_at = now(),
    issued_by = auth.uid()
  where id = part.id;
  perform ash_private.log_job(job.id, 'part_issued', null, null, null,
    jsonb_build_object('part', part.id, 'product', item.name || coalesce(' ' || item.variant_label, ''),
      'quantity', part.quantity_requested, 'technician', part.technician_id), operation);
end;
$$;

create function ash_private.reject_part_request(target_part uuid, reason text)
returns void language plpgsql security definer set search_path = ''
as $$
declare part public.repair_parts;
begin
  if ash_private.clean_note(reason) is null then raise exception 'ASH:reason_required' using errcode = 'P0001'; end if;
  select * into part from public.repair_parts where id = target_part for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if not (ash_private.has_permission('inventory.issue_parts')
      or part.requested_by = auth.uid() or part.technician_id = auth.uid()) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if part.status <> 'requested' then raise exception 'ASH:part_not_requested' using errcode = 'P0001'; end if;
  update public.repair_parts set status = 'rejected', rejected_reason = ash_private.clean_note(reason) where id = part.id;
  perform ash_private.log_job(part.job_id, 'part_rejected', null, null, ash_private.clean_note(reason),
    jsonb_build_object('part', part.id), null);
end;
$$;

-- What happened to the issued units: used on the device, to give back,
-- damaged, or missing (with a reason, for the administrator). Values are the
-- new totals. Used units are frozen once invoiced.
-- payload: {consumed, return_pending, damaged, missing, missing_reason, unit_price}
create function ash_private.record_part_usage(target_part uuid, payload jsonb, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  part public.repair_parts;
  v_consumed numeric;
  v_pending numeric;
  v_damaged numeric;
  v_missing numeric;
  v_price numeric;
  item public.products;
begin
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('repair_part_usage', key,
    jsonb_build_object('part', target_part, 'payload', payload));
  if replay then return; end if;
  select * into part from public.repair_parts where id = target_part;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if not (ash_private.has_permission('repairs.intake') or ash_private.has_permission('inventory.issue_parts')
      or part.technician_id = auth.uid() and ash_private.can_work_job(part.job_id)) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  perform ash_private.lock_job(part.job_id);
  select * into part from public.repair_parts where id = target_part for update;
  select * into item from public.products where id = part.product_id;
  if part.status <> 'issued' then raise exception 'ASH:part_not_issued' using errcode = 'P0001'; end if;
  v_consumed := case when payload ? 'consumed' then ash_private.money(payload ->> 'consumed') else part.consumed end;
  v_pending := case when payload ? 'return_pending' then ash_private.money(payload ->> 'return_pending') else part.return_pending end;
  v_damaged := case when payload ? 'damaged' then ash_private.money(payload ->> 'damaged') else part.damaged end;
  v_missing := case when payload ? 'missing' then ash_private.money(payload ->> 'missing') else part.missing end;
  v_price := case when nullif(payload ->> 'unit_price', '') is not null then ash_private.money(payload ->> 'unit_price')
    else part.unit_price end;
  if item.serialized and (v_consumed <> trunc(v_consumed) or v_pending <> trunc(v_pending)
      or v_damaged <> trunc(v_damaged) or v_missing <> trunc(v_missing)) then
    raise exception 'ASH:fractional_serialized' using errcode = 'P0001';
  end if;
  if part.invoice_id is not null and v_consumed <> part.consumed then
    raise exception 'ASH:part_invoiced' using errcode = 'P0001';
  end if;
  if v_missing > 0 and ash_private.clean_note(coalesce(payload ->> 'missing_reason', part.missing_reason)) is null then
    raise exception 'ASH:reason_required' using errcode = 'P0001';
  end if;
  if v_consumed + part.returned + v_pending + v_damaged + v_missing > part.quantity_issued then
    raise exception 'ASH:exceeds_issued' using errcode = 'P0001';
  end if;
  if part.missing_settled_at is not null and v_missing <> part.missing then
    raise exception 'ASH:missing_settled' using errcode = 'P0001';
  end if;
  update public.repair_parts set consumed = v_consumed, return_pending = v_pending, damaged = v_damaged,
    missing = v_missing, unit_price = v_price,
    missing_reason = case when v_missing > 0 then ash_private.clean_note(coalesce(payload ->> 'missing_reason',
      missing_reason)) end
  where id = part.id;
  perform ash_private.log_job(part.job_id, 'part_usage', null, null, null,
    jsonb_build_object('part', part.id, 'consumed', v_consumed, 'return_pending', v_pending, 'damaged', v_damaged,
      'missing', v_missing), operation);
end;
$$;

-- Unused units go back on the shelf only when an authorized employee has them
-- in hand: to the lots they left, newest first.
create function ash_private.confirm_part_return(target_part uuid, amount numeric, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  part public.repair_parts;
  item public.products;
  remaining numeric := amount;
  slot public.repair_part_lots;
  portion numeric;
begin
  perform ash_private.require_permission('inventory.issue_parts');
  if amount is null or amount <= 0 or amount <> round(amount, 2) then
    raise exception 'ASH:invalid_quantity' using errcode = 'P0001';
  end if;
  select * into operation, replay from ash_private.begin_operation('repair_part_return', key,
    jsonb_build_object('part', target_part, 'amount', amount));
  if replay then return; end if;
  select * into part from public.repair_parts where id = target_part;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  perform ash_private.lock_job(part.job_id);
  item := ash_private.lock_product(part.product_id);
  select * into part from public.repair_parts where id = target_part for update;
  if amount > part.return_pending then raise exception 'ASH:exceeds_pending' using errcode = 'P0001'; end if;
  for slot in
    select pl.* from public.repair_part_lots as pl join public.stock_lots as lot on lot.id = pl.lot_id
    where pl.part_id = part.id and pl.quantity - pl.consumed - pl.returned > 0
    order by lot.received_at desc, lot.sequence desc
    for update of pl
  loop
    exit when remaining = 0;
    portion := least(remaining, slot.quantity - slot.consumed - slot.returned);
    update public.repair_part_lots set returned = returned + portion where id = slot.id;
    update public.stock_lots set quantity_available = quantity_available + portion where id = slot.lot_id;
    insert into public.inventory_movements (operation_id, product_id, lot_id, kind, bucket, quantity, unit_cost,
      document_type, document_id, actor_id)
    values (operation, item.id, slot.lot_id, 'custody_return', 'available', portion, slot.unit_cost,
      'repair_part', part.id, auth.uid());
    remaining := remaining - portion;
  end loop;
  if remaining > 0 then raise exception 'ASH:exceeds_issued' using errcode = 'P0001'; end if;
  update public.repair_parts set return_pending = return_pending - amount, returned = returned + amount
    where id = part.id;
  perform ash_private.log_job(part.job_id, 'part_returned', null, null, null,
    jsonb_build_object('part', part.id, 'quantity', amount), operation);
end;
$$;

-- The administrator decides what happens about missing parts. Nothing is
-- deducted from anyone's pay automatically.
create function ash_private.settle_missing_part(target_part uuid, settlement text)
returns void language plpgsql security definer set search_path = ''
as $$
declare part public.repair_parts;
begin
  perform ash_private.require_permission('finance.manage');
  if ash_private.clean_note(settlement) is null then raise exception 'ASH:note_required' using errcode = 'P0001'; end if;
  select * into part from public.repair_parts where id = target_part for update;
  if not found or part.missing = 0 then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if part.missing_settled_at is not null then raise exception 'ASH:already_reviewed' using errcode = 'P0001'; end if;
  update public.repair_parts set missing_settled_at = now(), missing_settled_by = auth.uid(),
    missing_settlement = ash_private.clean_note(settlement)
  where id = part.id;
  perform ash_private.log_job(part.job_id, 'part_missing_settled', null, null, ash_private.clean_note(settlement),
    jsonb_build_object('part', part.id, 'missing', part.missing), null);
end;
$$;

-- Money ---------------------------------------------------------------------------

-- A deposit before the invoice, by the cashier or the assigned technician.
-- payload: {method, amount, reference, note}
create function ash_private.record_repair_deposit(target uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
begin
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  if not ash_private.can_collect_job(target) then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  select * into operation, replay from ash_private.begin_operation('repair_deposit', key,
    jsonb_build_object('job', target, 'payload', payload));
  if replay then return (select id from public.repair_payments where operation_id = operation); end if;
  job := ash_private.lock_job(target);
  if job.status in ('delivered', 'cancelled', 'completed') then raise exception 'ASH:job_closed' using errcode = 'P0001'; end if;
  if ash_private.job_invoice(job) is not null then raise exception 'ASH:job_invoiced' using errcode = 'P0001'; end if;
  return ash_private.post_repair_money(operation, job, 'deposit', payload ->> 'method',
    ash_private.money(payload ->> 'amount'), payload ->> 'reference', payload ->> 'note', null);
end;
$$;

-- Collects part or all of what an invoice still owes. Not new revenue.
create function ash_private.collect_repair_debt(target_invoice uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  invoice public.repair_invoices;
  job public.repair_jobs;
  owed numeric;
  pay_amount numeric := ash_private.money(payload ->> 'amount');
begin
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('repair_debt', key,
    jsonb_build_object('invoice', target_invoice, 'payload', payload));
  if replay then return (select id from public.repair_payments where operation_id = operation); end if;
  select * into invoice from public.repair_invoices where id = target_invoice for update;
  if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  if not ash_private.can_collect_job(invoice.job_id) then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  select * into job from public.repair_jobs where id = invoice.job_id;
  select balance into owed from public.repair_invoice_balances where invoice_id = invoice.id;
  if pay_amount > owed then raise exception 'ASH:overpaid' using errcode = 'P0001'; end if;
  return ash_private.post_repair_money(operation, job, 'payment', payload ->> 'method', pay_amount,
    payload ->> 'reference', payload ->> 'note', invoice.id);
end;
$$;

-- The administrator decides how much of an unused deposit goes back,
-- including after a cancellation. payload: {method, amount, note}
create function ash_private.refund_repair_deposit(target uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
  pay_amount numeric := ash_private.money(payload ->> 'amount');
begin
  perform ash_private.require_permission('finance.manage');
  if ash_private.clean_note(payload ->> 'note') is null then raise exception 'ASH:reason_required' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('repair_refund', key,
    jsonb_build_object('job', target, 'payload', payload));
  if replay then return (select id from public.repair_payments where operation_id = operation); end if;
  job := ash_private.lock_job(target);
  if pay_amount > ash_private.unapplied_deposits(ash_private.job_family(job.id)) then
    raise exception 'ASH:refund_exceeds_deposit' using errcode = 'P0001';
  end if;
  return ash_private.post_repair_money(operation, job, 'refund', payload ->> 'method', pay_amount, null,
    payload ->> 'note', null);
end;
$$;

-- Invoice ---------------------------------------------------------------------------

-- The cashier approves the final charges. One transaction: the repair lines
-- (labor, inspection, consumed parts costed from their issued lots), any
-- products sold on the same invoice (FIFO out of stock), deposits applied,
-- and new payments. Products must be paid in full; only the repair part can
-- stay owed. payload: {labor_charge, inspection_charge, discount,
--   parts: [{part_id, unit_price}], products: [{product_id, unit_id, quantity,
--   unit_price, serials}], payments: [{method, amount, reference}],
--   customer_agreed, approval_note, note}
create function ash_private.finalize_repair_invoice(target uuid, payload jsonb, key uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
  customer public.customers;
  family uuid[];
  invoice public.repair_invoices;
  next_number bigint;
  v_line smallint := 0;
  saved_line bigint;
  part public.repair_parts;
  item public.products;
  slot record;
  remaining numeric;
  portion numeric;
  part_price numeric;
  part_prices jsonb := '{}';
  entry jsonb;
  v_unit smallint;
  v_quantity numeric;
  v_base numeric;
  v_price numeric;
  v_amount numeric;
  v_min numeric;
  products_sum numeric := 0;
  repair_sum numeric := 0;
  v_discount numeric := ash_private.money(payload ->> 'discount');
  repair_net numeric;
  deposits numeric;
  pay jsonb;
  pay_method text;
  pay_amount numeric;
  methods text[] := '{}';
  cash_given numeric := 0;
  other_total numeric := 0;
  due_now numeric;
  v_change numeric;
  product_ids uuid[];
begin
  perform ash_private.require_permission('repairs.bill');
  if jsonb_typeof(payload) is distinct from 'object' then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('repair_invoice', key,
    jsonb_build_object('job', target, 'payload', payload));
  if replay then return (select id from public.repair_invoices where operation_id = operation); end if;
  job := ash_private.lock_job(target);
  if not (job.kind = 'workshop' and job.status in ('repaired', 'not_repaired')
      or job.kind = 'home' and job.status in ('booked', 'in_progress')) then
    raise exception 'ASH:not_ready_to_bill' using errcode = 'P0001';
  end if;
  if ash_private.job_invoice(job) is not null then raise exception 'ASH:job_invoiced' using errcode = 'P0001'; end if;
  family := ash_private.job_family(job.id);
  select * into customer from public.customers where id = job.customer_id;

  -- Charges as approved now.
  update public.repair_jobs set
    labor_charge = case when payload ? 'labor_charge' then ash_private.money(payload ->> 'labor_charge') else labor_charge end,
    inspection_charge = case when payload ? 'inspection_charge' then ash_private.money(payload ->> 'inspection_charge')
      else inspection_charge end,
    updated_at = now()
  where id = job.id returning * into job;
  for entry in select * from jsonb_array_elements(case when jsonb_typeof(payload -> 'parts') = 'array'
      then payload -> 'parts' else '[]' end) loop
    part_prices := part_prices || jsonb_build_object(entry ->> 'part_id', ash_private.money(entry ->> 'unit_price'));
  end loop;

  -- Lock items: parts and sold products, in id order.
  product_ids := array(select distinct product_id from public.repair_parts
      where job_id = any (family) and status = 'issued' and invoice_id is null and consumed > 0)
    || array(select (e ->> 'product_id')::uuid from jsonb_array_elements(case when jsonb_typeof(payload -> 'products') = 'array'
      then payload -> 'products' else '[]' end) as e);
  perform ash_private.lock_sale_products(product_ids);

  update ash_private.counters set value = value + 1 where name = 'sales_invoice' returning value into next_number;
  insert into public.repair_invoices (number, operation_id, job_id, job_round, customer_id, customer_name,
    customer_phone, cashier_id, cashier_name, shift_id, products_total, repair_gross, discount, repair_total, total,
    note)
  values (next_number, operation, job.id, job.round, customer.id, customer.name, customer.phone, auth.uid(),
    (select display_name from public.employees where id = auth.uid()), ash_private.open_shift_id(auth.uid()),
    0, 0, 0, 0, 0, ash_private.clean_note(payload ->> 'note'))
  returning * into invoice;

  if job.inspection_charge > 0 then
    v_line := v_line + 1;
    insert into public.repair_invoice_lines (invoice_id, line_no, kind, description, quantity, unit_price, amount)
    values (invoice.id, v_line, 'inspection', 'كشف', 1, job.inspection_charge, job.inspection_charge);
    repair_sum := repair_sum + job.inspection_charge;
  end if;
  if job.labor_charge > 0 then
    v_line := v_line + 1;
    insert into public.repair_invoice_lines (invoice_id, line_no, kind, description, quantity, unit_price, amount)
    values (invoice.id, v_line, 'labor', 'مصنعية', 1, job.labor_charge, job.labor_charge);
    repair_sum := repair_sum + job.labor_charge;
  end if;

  -- Consumed parts: cost from the lots the units were issued from, oldest
  -- first, recognized once (the part is stamped with this invoice).
  for part in select * from public.repair_parts
      where job_id = any (family) and status = 'issued' and invoice_id is null and consumed > 0
      order by requested_at for update loop
    select * into item from public.products where id = part.product_id;
    part_price := coalesce((part_prices ->> part.id::text)::numeric, part.unit_price);
    if part_price is null then raise exception 'ASH:price_required' using errcode = 'P0001'; end if;
    v_amount := round(part.consumed * part_price, 2);
    v_line := v_line + 1;
    insert into public.repair_invoice_lines (invoice_id, line_no, kind, description, product_id, part_id, unit_name,
      quantity, unit_price, amount)
    values (invoice.id, v_line, 'part', item.name || coalesce(' ' || item.variant_label, ''), item.id, part.id,
      (select name from public.units where id = item.base_unit_id), part.consumed, part_price, v_amount)
    returning id into saved_line;
    remaining := part.consumed;
    for slot in
      select pl.* from public.repair_part_lots as pl join public.stock_lots as lot on lot.id = pl.lot_id
      where pl.part_id = part.id and pl.quantity - pl.consumed - pl.returned > 0
      order by lot.received_at, lot.sequence
      for update of pl
    loop
      exit when remaining = 0;
      portion := least(remaining, slot.quantity - slot.consumed - slot.returned);
      update public.repair_part_lots set consumed = consumed + portion where id = slot.id;
      insert into public.repair_invoice_costs (line_id, lot_id, quantity, unit_cost)
      values (saved_line, slot.lot_id, portion, slot.unit_cost);
      remaining := remaining - portion;
    end loop;
    if remaining > 0 then raise exception 'ASH:exceeds_issued' using errcode = 'P0001'; end if;
    update public.repair_parts set invoice_id = invoice.id, unit_price = part_price where id = part.id;
    repair_sum := repair_sum + v_amount;
  end loop;

  if v_discount > repair_sum then raise exception 'ASH:discount_exceeds_amount' using errcode = 'P0001'; end if;
  repair_net := repair_sum - v_discount;
  -- Approval for a price above what the customer was told (decision 2).
  job.quoted_price := ash_private.check_price_increase(job, repair_net, (payload ->> 'customer_agreed')::boolean,
    payload ->> 'approval_note', operation);
  update public.repair_jobs set quoted_price = coalesce(job.quoted_price, repair_net) where id = job.id;

  -- Products sold on the same invoice: FIFO out of stock with costs.
  for entry in select * from jsonb_array_elements(case when jsonb_typeof(payload -> 'products') = 'array'
      then payload -> 'products' else '[]' end) loop
    select * into item from public.products where id = (entry ->> 'product_id')::uuid;
    if not found then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
    if not item.active then raise exception 'ASH:product_inactive' using errcode = 'P0001'; end if;
    v_unit := coalesce(nullif(entry ->> 'unit_id', '')::smallint, item.base_unit_id);
    v_quantity := (entry ->> 'quantity')::numeric;
    if v_quantity is null or v_quantity <= 0 or v_quantity <> round(v_quantity, 2) then
      raise exception 'ASH:invalid_quantity' using errcode = 'P0001';
    end if;
    v_base := ash_private.base_quantity(item, v_unit, v_quantity);
    v_price := case when nullif(entry ->> 'unit_price', '') is not null then ash_private.money(entry ->> 'unit_price')
      else round(ash_private.retail_price(item.id) * (select factor from public.product_units
        where product_id = item.id and unit_id = v_unit), 2) end;
    if v_price is null then raise exception 'ASH:price_required' using errcode = 'P0001'; end if;
    v_amount := round(v_quantity * v_price, 2);
    v_min := case when item.min_price is not null then round(item.min_price * v_base, 2) end;
    if v_min is not null and v_amount < v_min and not ash_private.has_permission('sales.below_minimum') then
      raise exception 'ASH:below_minimum' using errcode = 'P0001';
    end if;
    v_line := v_line + 1;
    insert into public.repair_invoice_lines (invoice_id, line_no, kind, description, product_id, unit_name, quantity,
      unit_price, amount, serials)
    values (invoice.id, v_line, 'product', item.name || coalesce(' ' || item.variant_label, ''), item.id,
      (select name from public.units where id = v_unit), v_quantity, v_price, v_amount,
      ash_private.clean_serials(array(select jsonb_array_elements_text(coalesce(entry -> 'serials', '[]')))))
    returning id into saved_line;
    for slot in select * from ash_private.take_stock(operation, item, v_base, 'sale', 'available', null,
        array(select jsonb_array_elements_text(coalesce(entry -> 'serials', '[]'))), null, null, null,
        'repair_invoice', invoice.id) loop
      insert into public.repair_invoice_costs (line_id, lot_id, quantity, unit_cost)
      values (saved_line, slot.lot_id, slot.quantity, slot.unit_cost);
    end loop;
    products_sum := products_sum + v_amount;
  end loop;

  if v_line = 0 then raise exception 'ASH:lines_required' using errcode = 'P0001'; end if;

  -- Deposits (net of refunds) apply to the repair part only.
  deposits := ash_private.unapplied_deposits(family);
  if deposits > repair_net then raise exception 'ASH:deposit_exceeds_total' using errcode = 'P0001'; end if;
  update public.repair_payments set applied_invoice_id = invoice.id
    where job_id = any (family) and kind in ('deposit', 'refund') and applied_invoice_id is null;
  due_now := products_sum + repair_net - deposits;

  -- New payments: products first, so any balance left is repair debt only.
  for pay in select * from jsonb_array_elements(case when jsonb_typeof(payload -> 'payments') = 'array'
      then payload -> 'payments' else '[]' end) loop
    pay_method := pay ->> 'method';
    pay_amount := ash_private.money(pay ->> 'amount');
    if pay_method is null or pay_method not in ('cash', 'card', 'instapay', 'wallet', 'bank_transfer')
      or pay_method = any (methods) then
      raise exception 'ASH:invalid_payment' using errcode = 'P0001';
    end if;
    if pay_amount = 0 then continue; end if;
    methods := methods || pay_method;
    if pay_method = 'cash' then cash_given := pay_amount; else other_total := other_total + pay_amount; end if;
  end loop;
  if other_total > due_now then raise exception 'ASH:overpaid' using errcode = 'P0001'; end if;
  v_change := greatest(cash_given + other_total - due_now, 0);
  if cash_given > 0 and cash_given - v_change = 0 then raise exception 'ASH:overpaid' using errcode = 'P0001'; end if;
  if cash_given + other_total - v_change < products_sum then
    raise exception 'ASH:products_not_paid' using errcode = 'P0001';
  end if;

  update public.repair_invoices set products_total = products_sum, repair_gross = repair_sum, discount = v_discount,
    repair_total = repair_net, total = products_sum + repair_net, cash_tendered = cash_given, change_due = v_change
  where id = invoice.id;
  for pay in select * from jsonb_array_elements(case when jsonb_typeof(payload -> 'payments') = 'array'
      then payload -> 'payments' else '[]' end) loop
    pay_method := pay ->> 'method';
    pay_amount := case when pay_method = 'cash' then cash_given - v_change else ash_private.money(pay ->> 'amount') end;
    if pay_amount = 0 then continue; end if;
    perform ash_private.post_repair_money(operation, job, 'payment', pay_method, pay_amount, pay ->> 'reference',
      null, invoice.id);
  end loop;

  perform ash_private.log_job(job.id, 'invoiced', null, null, null,
    jsonb_build_object('invoice', invoice.id, 'number', next_number, 'total', products_sum + repair_net,
      'deposits', deposits), operation);
  if job.kind = 'home' then
    update public.repair_jobs set status = 'completed', updated_at = now() where id = job.id;
    perform ash_private.log_job(job.id, 'status', job.status, 'completed', null, '{}', operation);
  end if;
  return invoice.id;
exception
  when check_violation then raise exception 'ASH:invalid' using errcode = 'P0001';
  when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'ASH:invalid' using errcode = 'P0001';
end;
$$;

-- The device goes back to the customer, paid or not (decision 5). Any balance
-- stays as customer debt.
create function ash_private.deliver_repair(target uuid, note text, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
  invoice uuid;
  owed numeric;
begin
  if not (ash_private.has_permission('repairs.bill') or ash_private.has_permission('repairs.intake')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  select * into operation, replay from ash_private.begin_operation('repair_deliver', key,
    jsonb_build_object('job', target, 'note', note));
  if replay then return; end if;
  job := ash_private.lock_job(target);
  if job.kind <> 'workshop' or job.status not in ('repaired', 'not_repaired') then
    raise exception 'ASH:invalid_transition' using errcode = 'P0001';
  end if;
  invoice := ash_private.job_invoice(job);
  if invoice is null then raise exception 'ASH:invoice_required' using errcode = 'P0001'; end if;
  select balance into owed from public.repair_invoice_balances where invoice_id = invoice;
  update public.repair_jobs set status = 'delivered', updated_at = now() where id = job.id;
  perform ash_private.log_job(job.id, 'status', job.status, 'delivered', ash_private.clean_note(note), '{}', operation);
  if owed > 0 then
    perform ash_private.log_job(job.id, 'delivered_with_debt', null, null, ash_private.clean_note(note),
      jsonb_build_object('invoice', invoice, 'balance', owed), operation);
  end if;
end;
$$;

-- No labor warranty: the same problem reopens the job. The earlier invoice and
-- history stay; new charges start from zero and bill on a new invoice.
create function ash_private.reopen_repair(target uuid, reason text, key uuid)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  operation uuid;
  replay boolean;
  job public.repair_jobs;
begin
  perform ash_private.require_permission('repairs.intake');
  if ash_private.clean_note(reason) is null then raise exception 'ASH:reason_required' using errcode = 'P0001'; end if;
  select * into operation, replay from ash_private.begin_operation('repair_reopen', key,
    jsonb_build_object('job', target, 'reason', reason));
  if replay then return; end if;
  job := ash_private.lock_job(target);
  if job.kind <> 'workshop' or job.status <> 'delivered' then
    raise exception 'ASH:invalid_transition' using errcode = 'P0001';
  end if;
  update public.repair_jobs set status = 'received', round = round + 1, labor_charge = 0, inspection_charge = 0,
    quoted_price = null, outcome_reason = null, updated_at = now()
  where id = job.id;
  perform ash_private.log_job(job.id, 'reopened', 'delivered', 'received', ash_private.clean_note(reason),
    jsonb_build_object('round', job.round + 1), operation);
end;
$$;

-- Reads ---------------------------------------------------------------------------

create function ash_private.my_custody_balance()
returns numeric language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(amount), 0) from public.fund_movements
  where account = 'custody' and custodian_id = (select auth.uid());
$$;

create function ash_private.custody_balances()
returns table (technician_id uuid, technician_name text, balance numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (ash_private.has_permission('finance.manage') or ash_private.has_permission('finance.receive_custody')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  return query
    select movement.custodian_id, employee.display_name, sum(movement.amount)::numeric
    from public.fund_movements as movement join public.employees as employee on employee.id = movement.custodian_id
    where movement.account = 'custody'
    group by movement.custodian_id, employee.display_name
    having sum(movement.amount) <> 0;
end;
$$;

-- What each customer still owes on repair invoices.
create function ash_private.customer_debts()
returns table (customer_id uuid, name text, phone text, balance numeric, invoices bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not (ash_private.has_permission('finance.collect') or ash_private.has_permission('finance.manage')
      or ash_private.has_permission('repairs.bill')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  return query
    select customer.id, customer.name, customer.phone, sum(owed.balance)::numeric, count(*)
    from public.repair_invoice_balances as owed join public.customers as customer on customer.id = owed.customer_id
    where owed.balance > 0
    group by customer.id, customer.name, customer.phone
    order by sum(owed.balance) desc;
end;
$$;

create or replace function ash_private.fund_balances()
returns table (account text, balance numeric)
language plpgsql stable security definer set search_path = ''
as $$
begin
  perform ash_private.require_permission('finance.manage');
  return query
    select accounts.account, coalesce(sum(movement.amount), 0)::numeric
    from (values ('cash'), ('bank_transfer'), ('instapay'), ('wallet'), ('custody')) as accounts (account)
    left join public.fund_movements as movement on movement.account = accounts.account
    group by accounts.account;
end;
$$;

-- Row-level security ----------------------------------------------------------

alter table public.customer_addresses enable row level security;
alter table public.customer_complaints enable row level security;
alter table public.customer_complaint_events enable row level security;
alter table public.product_requests enable row level security;
alter table public.repair_jobs enable row level security;
alter table public.repair_assignments enable row level security;
alter table public.repair_job_events enable row level security;
alter table public.repair_invoices enable row level security;
alter table public.repair_invoice_lines enable row level security;
alter table public.repair_invoice_costs enable row level security;
alter table public.repair_parts enable row level security;
alter table public.repair_part_lots enable row level security;
alter table public.repair_payments enable row level security;

create function ash_private.can_read_customers()
returns boolean language sql stable security definer set search_path = ''
as $$
  select ash_private.has_permission('customers.manage') or ash_private.has_permission('sales.checkout')
    or ash_private.has_permission('sales.read_others') or ash_private.has_permission('repairs.read_all')
    or ash_private.has_permission('repairs.intake');
$$;

-- Technicians see the customers of the jobs they are assigned to.
create function ash_private.can_read_customer(target uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select ash_private.can_read_customers() or ash_private.has_permission('repairs.read_assigned') and exists (
    select from public.repair_jobs as job join public.repair_assignments as assignment on assignment.job_id = job.id
    where job.customer_id = target and assignment.technician_id = (select auth.uid()) and assignment.status = 'active');
$$;

drop policy customer_read on public.customers;
create policy customer_read on public.customers for select to authenticated
  using ((select ash_private.can_read_customers()) or ash_private.can_read_customer(id));
create policy customer_address_read on public.customer_addresses for select to authenticated
  using ((select ash_private.can_read_customers()) or ash_private.can_read_customer(customer_id));
create policy complaint_read on public.customer_complaints for select to authenticated
  using ((select ash_private.can_read_customers()));
create policy complaint_event_read on public.customer_complaint_events for select to authenticated
  using ((select ash_private.can_read_customers()));
create policy product_request_read on public.product_requests for select to authenticated
  using ((select ash_private.can_read_customers()));
create policy repair_job_read on public.repair_jobs for select to authenticated
  using (ash_private.can_read_job(id));
create policy repair_assignment_read on public.repair_assignments for select to authenticated
  using (ash_private.can_read_job(job_id));
create policy repair_event_read on public.repair_job_events for select to authenticated
  using (ash_private.can_read_job(job_id));
create policy repair_part_read on public.repair_parts for select to authenticated
  using (ash_private.can_read_job(job_id) or (select ash_private.has_permission('inventory.issue_parts')));
create policy repair_part_lot_read on public.repair_part_lots for select to authenticated
  using ((select ash_private.has_permission('finance.read_costs')));
create policy repair_invoice_read on public.repair_invoices for select to authenticated
  using (ash_private.can_read_job(job_id) or (select ash_private.has_permission('repairs.bill'))
    or (select ash_private.has_permission('finance.manage')));
create policy repair_invoice_line_read on public.repair_invoice_lines for select to authenticated
  using (exists (select from public.repair_invoices as invoice where invoice.id = invoice_id));
create policy repair_invoice_cost_read on public.repair_invoice_costs for select to authenticated
  using ((select ash_private.has_permission('finance.read_costs')));
create policy repair_payment_read on public.repair_payments for select to authenticated
  using (ash_private.can_read_job(job_id) or (select ash_private.has_permission('repairs.bill'))
    or (select ash_private.has_permission('finance.manage')));

revoke all on public.customer_addresses, public.customer_complaints, public.customer_complaint_events,
  public.product_requests, public.repair_jobs, public.repair_assignments, public.repair_job_events,
  public.repair_invoices, public.repair_invoice_lines, public.repair_invoice_costs, public.repair_parts,
  public.repair_part_lots, public.repair_payments, public.repair_invoice_balances from public, anon, authenticated;
grant select on public.customer_addresses, public.customer_complaints, public.customer_complaint_events,
  public.product_requests, public.repair_jobs, public.repair_assignments, public.repair_job_events,
  public.repair_invoices, public.repair_invoice_lines, public.repair_invoice_costs, public.repair_parts,
  public.repair_part_lots, public.repair_payments, public.repair_invoice_balances to authenticated;
revoke all on sequence public.repair_job_seq, public.customer_complaint_seq from public, anon, authenticated;

-- Public command wrappers -----------------------------------------------------

create function public.save_maintenance_settings(workshop_fee numeric, home_fee numeric)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.save_maintenance_settings(workshop_fee, home_fee); $$;
create function public.update_customer(target uuid, payload jsonb)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.update_customer(target, payload); $$;
create function public.add_customer_address(target uuid, address_label text, address_text text)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.add_customer_address(target, address_label, address_text); $$;
create function public.archive_customer_address(target uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.archive_customer_address(target); $$;
create function public.create_complaint(payload jsonb)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.create_complaint(payload); $$;
create function public.update_complaint(target uuid, new_status text, note text)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.update_complaint(target, new_status, note); $$;
create function public.save_product_request(payload jsonb)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.save_product_request(payload); $$;
create function public.close_product_request(target uuid, outcome text, closing_note text)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.close_product_request(target, outcome, closing_note); $$;
create function public.create_repair_job(payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.create_repair_job(payload, key); $$;
create function public.update_repair_job(target uuid, payload jsonb)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.update_repair_job(target, payload); $$;
create function public.set_repair_status(target uuid, new_status text, note text, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.set_repair_status(target, new_status, note, key); $$;
create function public.reschedule_home_visit(target uuid, new_date date, new_start time, new_end time,
  reason text, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.reschedule_home_visit(target, new_date, new_start, new_end, reason, key); $$;
create function public.transfer_to_workshop(target uuid, note text, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.transfer_to_workshop(target, note, key); $$;
create function public.assign_technician(target uuid, technician uuid, assignment_role text, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.assign_technician(target, technician, assignment_role, key); $$;
create function public.remove_technician(target uuid, technician uuid, reason text)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.remove_technician(target, technician, reason); $$;
create function public.reject_assignment(target uuid, reason text)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.reject_assignment(target, reason); $$;
create function public.save_repair_price(target uuid, payload jsonb, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.save_repair_price(target, payload, key); $$;
create function public.request_repair_part(target uuid, payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.request_repair_part(target, payload, key); $$;
create function public.issue_repair_part(target_part uuid, serials text[], key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.issue_repair_part(target_part, serials, key); $$;
create function public.reject_part_request(target_part uuid, reason text)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.reject_part_request(target_part, reason); $$;
create function public.record_part_usage(target_part uuid, payload jsonb, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.record_part_usage(target_part, payload, key); $$;
create function public.confirm_part_return(target_part uuid, amount numeric, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.confirm_part_return(target_part, amount, key); $$;
create function public.settle_missing_part(target_part uuid, settlement text)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.settle_missing_part(target_part, settlement); $$;
create function public.record_repair_deposit(target uuid, payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.record_repair_deposit(target, payload, key); $$;
create function public.collect_repair_debt(target_invoice uuid, payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.collect_repair_debt(target_invoice, payload, key); $$;
create function public.refund_repair_deposit(target uuid, payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.refund_repair_deposit(target, payload, key); $$;
create function public.finalize_repair_invoice(target uuid, payload jsonb, key uuid)
returns uuid language sql security invoker set search_path = ''
as $$ select ash_private.finalize_repair_invoice(target, payload, key); $$;
create function public.deliver_repair(target uuid, note text, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.deliver_repair(target, note, key); $$;
create function public.reopen_repair(target uuid, reason text, key uuid)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.reopen_repair(target, reason, key); $$;
create function public.my_custody_balance()
returns numeric language sql stable security invoker set search_path = ''
as $$ select ash_private.my_custody_balance(); $$;
create function public.custody_balances()
returns table (technician_id uuid, technician_name text, balance numeric)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.custody_balances(); $$;
create function public.customer_debts()
returns table (customer_id uuid, name text, phone text, balance numeric, invoices bigint)
language sql stable security invoker set search_path = ''
as $$ select * from ash_private.customer_debts(); $$;

-- Internal helpers: no direct calls.
revoke execute on function ash_private.is_assigned(uuid), ash_private.can_read_job(uuid),
  ash_private.can_work_job(uuid), ash_private.can_collect_job(uuid), ash_private.lock_job(uuid),
  ash_private.log_job(uuid, text, text, text, text, jsonb, uuid), ash_private.job_family(uuid),
  ash_private.job_transition_allowed(text, text, text), ash_private.job_invoice(public.repair_jobs),
  ash_private.unapplied_deposits(uuid[]), ash_private.job_estimate(public.repair_jobs),
  ash_private.post_repair_money(uuid, public.repair_jobs, text, text, numeric, text, text, uuid),
  ash_private.clean_phone(text), ash_private.require_customer_editor(),
  ash_private.put_assignment(uuid, uuid, text, uuid),
  ash_private.check_price_increase(public.repair_jobs, numeric, boolean, text, uuid),
  ash_private.retail_price(uuid), ash_private.can_read_customers(), ash_private.can_read_customer(uuid)
  from public, anon, authenticated;
-- Row-security predicates run as the reading employee.
grant execute on function ash_private.can_read_job(uuid), ash_private.can_read_customers(),
  ash_private.can_read_customer(uuid) to authenticated;

revoke execute on function ash_private.save_maintenance_settings(numeric, numeric),
  ash_private.update_customer(uuid, jsonb), ash_private.add_customer_address(uuid, text, text),
  ash_private.archive_customer_address(uuid), ash_private.create_complaint(jsonb),
  ash_private.update_complaint(uuid, text, text), ash_private.save_product_request(jsonb),
  ash_private.close_product_request(uuid, text, text), ash_private.create_repair_job(jsonb, uuid),
  ash_private.update_repair_job(uuid, jsonb), ash_private.set_repair_status(uuid, text, text, uuid),
  ash_private.reschedule_home_visit(uuid, date, time, time, text, uuid),
  ash_private.transfer_to_workshop(uuid, text, uuid), ash_private.assign_technician(uuid, uuid, text, uuid),
  ash_private.remove_technician(uuid, uuid, text), ash_private.reject_assignment(uuid, text),
  ash_private.save_repair_price(uuid, jsonb, uuid), ash_private.request_repair_part(uuid, jsonb, uuid),
  ash_private.issue_repair_part(uuid, text[], uuid), ash_private.reject_part_request(uuid, text),
  ash_private.record_part_usage(uuid, jsonb, uuid), ash_private.confirm_part_return(uuid, numeric, uuid),
  ash_private.settle_missing_part(uuid, text), ash_private.record_repair_deposit(uuid, jsonb, uuid),
  ash_private.collect_repair_debt(uuid, jsonb, uuid), ash_private.refund_repair_deposit(uuid, jsonb, uuid),
  ash_private.finalize_repair_invoice(uuid, jsonb, uuid), ash_private.deliver_repair(uuid, text, uuid),
  ash_private.reopen_repair(uuid, text, uuid), ash_private.my_custody_balance(), ash_private.custody_balances(),
  ash_private.customer_debts()
  from public, anon;
grant execute on function ash_private.save_maintenance_settings(numeric, numeric),
  ash_private.update_customer(uuid, jsonb), ash_private.add_customer_address(uuid, text, text),
  ash_private.archive_customer_address(uuid), ash_private.create_complaint(jsonb),
  ash_private.update_complaint(uuid, text, text), ash_private.save_product_request(jsonb),
  ash_private.close_product_request(uuid, text, text), ash_private.create_repair_job(jsonb, uuid),
  ash_private.update_repair_job(uuid, jsonb), ash_private.set_repair_status(uuid, text, text, uuid),
  ash_private.reschedule_home_visit(uuid, date, time, time, text, uuid),
  ash_private.transfer_to_workshop(uuid, text, uuid), ash_private.assign_technician(uuid, uuid, text, uuid),
  ash_private.remove_technician(uuid, uuid, text), ash_private.reject_assignment(uuid, text),
  ash_private.save_repair_price(uuid, jsonb, uuid), ash_private.request_repair_part(uuid, jsonb, uuid),
  ash_private.issue_repair_part(uuid, text[], uuid), ash_private.reject_part_request(uuid, text),
  ash_private.record_part_usage(uuid, jsonb, uuid), ash_private.confirm_part_return(uuid, numeric, uuid),
  ash_private.settle_missing_part(uuid, text), ash_private.record_repair_deposit(uuid, jsonb, uuid),
  ash_private.collect_repair_debt(uuid, jsonb, uuid), ash_private.refund_repair_deposit(uuid, jsonb, uuid),
  ash_private.finalize_repair_invoice(uuid, jsonb, uuid), ash_private.deliver_repair(uuid, text, uuid),
  ash_private.reopen_repair(uuid, text, uuid), ash_private.my_custody_balance(), ash_private.custody_balances(),
  ash_private.customer_debts()
  to authenticated;

revoke all on function public.save_maintenance_settings(numeric, numeric), public.update_customer(uuid, jsonb),
  public.add_customer_address(uuid, text, text), public.archive_customer_address(uuid),
  public.create_complaint(jsonb), public.update_complaint(uuid, text, text), public.save_product_request(jsonb),
  public.close_product_request(uuid, text, text), public.create_repair_job(jsonb, uuid),
  public.update_repair_job(uuid, jsonb), public.set_repair_status(uuid, text, text, uuid),
  public.reschedule_home_visit(uuid, date, time, time, text, uuid), public.transfer_to_workshop(uuid, text, uuid),
  public.assign_technician(uuid, uuid, text, uuid), public.remove_technician(uuid, uuid, text),
  public.reject_assignment(uuid, text), public.save_repair_price(uuid, jsonb, uuid),
  public.request_repair_part(uuid, jsonb, uuid), public.issue_repair_part(uuid, text[], uuid),
  public.reject_part_request(uuid, text), public.record_part_usage(uuid, jsonb, uuid),
  public.confirm_part_return(uuid, numeric, uuid), public.settle_missing_part(uuid, text),
  public.record_repair_deposit(uuid, jsonb, uuid), public.collect_repair_debt(uuid, jsonb, uuid),
  public.refund_repair_deposit(uuid, jsonb, uuid), public.finalize_repair_invoice(uuid, jsonb, uuid),
  public.deliver_repair(uuid, text, uuid), public.reopen_repair(uuid, text, uuid), public.my_custody_balance(),
  public.custody_balances(), public.customer_debts()
  from public, anon, authenticated;
grant execute on function public.save_maintenance_settings(numeric, numeric), public.update_customer(uuid, jsonb),
  public.add_customer_address(uuid, text, text), public.archive_customer_address(uuid),
  public.create_complaint(jsonb), public.update_complaint(uuid, text, text), public.save_product_request(jsonb),
  public.close_product_request(uuid, text, text), public.create_repair_job(jsonb, uuid),
  public.update_repair_job(uuid, jsonb), public.set_repair_status(uuid, text, text, uuid),
  public.reschedule_home_visit(uuid, date, time, time, text, uuid), public.transfer_to_workshop(uuid, text, uuid),
  public.assign_technician(uuid, uuid, text, uuid), public.remove_technician(uuid, uuid, text),
  public.reject_assignment(uuid, text), public.save_repair_price(uuid, jsonb, uuid),
  public.request_repair_part(uuid, jsonb, uuid), public.issue_repair_part(uuid, text[], uuid),
  public.reject_part_request(uuid, text), public.record_part_usage(uuid, jsonb, uuid),
  public.confirm_part_return(uuid, numeric, uuid), public.settle_missing_part(uuid, text),
  public.record_repair_deposit(uuid, jsonb, uuid), public.collect_repair_debt(uuid, jsonb, uuid),
  public.refund_repair_deposit(uuid, jsonb, uuid), public.finalize_repair_invoice(uuid, jsonb, uuid),
  public.deliver_repair(uuid, text, uuid), public.reopen_repair(uuid, text, uuid), public.my_custody_balance(),
  public.custody_balances(), public.customer_debts()
  to authenticated;
