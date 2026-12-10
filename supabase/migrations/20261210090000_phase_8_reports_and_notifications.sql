-- Phase 8 reports and notifications: the administrator's dashboard, the
-- company reports (each one a permission the administrator can grant), and
-- in-app notifications created by the database in the same transaction as
-- the event that causes them.
--
-- Eslam's decisions (10 December 2026):
-- 1. The dashboard and every report are for the administrator by default.
--    Each report is its own permission (reports.<name>) that the
--    administrator can grant to an employee. Cost figures need
--    finance.read_costs and profit figures finance.read_profits, on screen
--    and in exports: the report functions return them as null otherwise.
-- 2. PDF export is a print-ready A4 page; no server PDF library.
-- 3. A purchase line notifies the administrator only when its unit cost is
--    above the item's previous cost by more than the percentage in settings
--    (default 5%).
-- 4. Low stock notifies once per drop: when available stock falls to or below
--    the item's threshold, and not again until it is restocked above the
--    threshold and falls again.
--
-- Settled by the specification: revenue is recognized when an invoice is
-- issued, not when cash is collected, so a debt collection changes funds and
-- receivables but never revenue. Every date range is whole Cairo days.
--
-- Profit (money_by_day):
--   net sales      = final sales invoices - sales refunds (returns and
--                    warranty refunds)
--   sales cost     = FIFO cost of units sold - cost of units returned to
--                    sellable stock + cost of warranty replacement units
--   repair revenue = repair invoices
--   repair cost    = lot cost of the parts and items on repair invoices
--   gross profit   = net sales - sales cost + repair revenue - repair cost
--                    - expenses linked to a repair job
--   net profit     = gross profit - commissions earned - other expenses

-- Report permissions ----------------------------------------------------------

-- reports.read is the administrator's dashboard.
insert into public.permissions (code, default_roles) values
  ('reports.sales', array['admin']),
  ('reports.purchases', array['admin']),
  ('reports.inventory', array['admin']),
  ('reports.valuation', array['admin']),
  ('reports.movements', array['admin']),
  ('reports.low_stock', array['admin']),
  ('reports.damaged', array['admin']),
  ('reports.maintenance', array['admin']),
  ('reports.home_service', array['admin']),
  ('reports.revenue', array['admin']),
  ('reports.gross_profit', array['admin']),
  ('reports.net_profit', array['admin']),
  ('reports.expenses', array['admin']),
  ('reports.receivables', array['admin']),
  ('reports.payables', array['admin']),
  ('reports.supplier_statement', array['admin']),
  ('reports.custody', array['admin']),
  ('reports.parts_custody', array['admin']),
  ('reports.returns', array['admin']),
  ('reports.commissions', array['admin']),
  ('reports.employees', array['admin'])
on conflict (code) do nothing;

-- Decision 3: the cost increase that is worth a notification.
alter table public.shop_settings
  add column cost_alert_percent numeric(5, 2) not null default 5 check (cost_alert_percent between 0 and 1000);

-- Notifications -----------------------------------------------------------------

-- One row per person. The screen builds the sentence from kind and detail.
-- The same event on the same record is not sent again to someone who has
-- not read it yet (notifications_unread_once).
create table public.notifications (
  id bigint generated always as identity primary key,
  recipient_id uuid not null references public.employees (id),
  kind text not null check (kind in (
    'low_stock', 'cost_increase', 'count_difference', 'cash_discrepancy', 'missing_part', 'custody_review',
    'new_complaint', 'repair_ready', 'visit_completed', 'product_available', 'assignment_rejected', 'part_requested',
    'job_assigned', 'assignment_removed', 'visit_rescheduled', 'part_issued', 'handover_confirmed',
    'handover_declined')),
  detail jsonb not null default '{}',
  link text not null check (link like '/workspace%' and length(link) <= 300),
  record_type text not null,
  record_id text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create unique index notifications_unread_once on public.notifications (recipient_id, kind, record_type, record_id)
  where read_at is null;
create index notifications_recipient_idx on public.notifications (recipient_id, created_at desc);
create index notifications_unread_idx on public.notifications (recipient_id) where read_at is null;

-- Decision 4: products already alerted for this drop.
create table ash_private.low_stock_flags (
  product_id uuid primary key references public.products (id),
  flagged_at timestamptz not null default now()
);

-- A waiting request whose product is in stock has been announced. It is
-- re-armed when the product runs out again. A request never reserves stock.
alter table public.product_requests add column stock_notified boolean not null default false;

-- Helpers -----------------------------------------------------------------------

create function ash_private.cairo_start(day date)
returns timestamptz language sql immutable set search_path = ''
as $$ select day::timestamp at time zone 'Africa/Cairo'; $$;

create function ash_private.cairo_day(instant timestamptz)
returns date language sql immutable set search_path = ''
as $$ select (instant at time zone 'Africa/Cairo')::date; $$;

create function ash_private.check_range(from_date date, to_date date)
returns void language plpgsql immutable set search_path = ''
as $$
begin
  if from_date is null or to_date is null or from_date > to_date or to_date - from_date > 1100 then
    raise exception 'ASH:invalid_range' using errcode = 'P0001';
  end if;
end;
$$;

-- Active employees who hold a permission, by role template and overrides.
create function ash_private.holders(requested_code text)
returns uuid[] language sql stable security definer set search_path = ''
as $$
  select coalesce(array_agg(employee.id), '{}')
  from public.employees as employee
  join public.permissions as permission on permission.code = requested_code
  left join public.employee_permission_overrides as override
    on override.employee_id = employee.id and override.permission_code = permission.code
  where employee.active and coalesce(override.allowed, employee.role = any (permission.default_roles));
$$;

create function ash_private.admin_ids()
returns uuid[] language sql stable security definer set search_path = ''
as $$ select coalesce(array_agg(id), '{}') from public.employees where active and role = 'admin'; $$;

-- Sends one notification to each recipient. The employee who caused the
-- event is skipped unless include_actor (things they still need to act on).
create function ash_private.notify(recipients uuid[], note_kind text, note_detail jsonb, note_link text,
  rec_type text, rec_id text, include_actor boolean default false)
returns void language sql security definer set search_path = ''
as $$
  insert into public.notifications (recipient_id, kind, detail, link, record_type, record_id)
  select distinct recipient, note_kind, coalesce(note_detail, '{}'), note_link, rec_type, rec_id
  from unnest(recipients) as recipient
  where recipient is not null and (include_actor or recipient is distinct from (select auth.uid()))
  on conflict (recipient_id, kind, record_type, record_id) where read_at is null do nothing;
$$;

create function ash_private.product_label(item public.products)
returns text language sql immutable set search_path = ''
as $$ select item.name || coalesce(' ' || item.variant_label, ''); $$;

-- Low stock (decision 4) and requested products arriving --------------------------

create function ash_private.check_low_stock(item public.products, available numeric)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if item.active and item.low_stock_threshold is not null and available <= item.low_stock_threshold then
    insert into ash_private.low_stock_flags (product_id) values (item.id) on conflict (product_id) do nothing;
    if found then
      perform ash_private.notify(ash_private.holders('inventory.manage'), 'low_stock',
        jsonb_build_object('product', ash_private.product_label(item), 'available', available,
          'threshold', item.low_stock_threshold),
        '/workspace/inventory/products/' || item.id, 'product', item.id::text, true);
    end if;
  else
    delete from ash_private.low_stock_flags where product_id = item.id;
  end if;
end;
$$;

create function ash_private.check_requests(item public.products, available numeric)
returns void language plpgsql security definer set search_path = ''
as $$
declare request record;
begin
  if available <= 0 then
    update public.product_requests set stock_notified = false
      where product_id = item.id and status = 'waiting' and stock_notified;
    return;
  end if;
  for request in
    update public.product_requests as entry set stock_notified = true
    from public.customers as customer
    where entry.product_id = item.id and entry.status = 'waiting' and not entry.stock_notified
      and customer.id = entry.customer_id
    returning entry.id, entry.quantity, customer.name as customer_name, customer.phone
  loop
    perform ash_private.notify(ash_private.holders('customers.manage'), 'product_available',
      jsonb_build_object('product', ash_private.product_label(item), 'customer', request.customer_name,
        'phone', request.phone, 'quantity', request.quantity, 'available', available),
      '/workspace/customers/requests', 'product_request', request.id::text);
  end loop;
end;
$$;

create function ash_private.on_stock_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  item public.products;
  available numeric;
begin
  select * into item from public.products where id = new.product_id;
  available := ash_private.available_quantity(item.id);
  perform ash_private.check_low_stock(item, available);
  perform ash_private.check_requests(item, available);
  return null;
end;
$$;

create trigger stock_lots_notify after insert or update of quantity_available on public.stock_lots
  for each row execute function ash_private.on_stock_change();

create function ash_private.on_threshold_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform ash_private.check_low_stock(new, ash_private.available_quantity(new.id));
  return null;
end;
$$;

create trigger products_threshold_notify after update of low_stock_threshold, active on public.products
  for each row when (old.low_stock_threshold is distinct from new.low_stock_threshold or old.active <> new.active)
  execute function ash_private.on_threshold_change();

-- A request saved while the item is on the shelf has nothing to announce.
create function ash_private.before_request()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  new.stock_notified := new.product_id is not null and ash_private.available_quantity(new.product_id) > 0;
  return new;
end;
$$;

create trigger product_requests_stock before insert on public.product_requests
  for each row execute function ash_private.before_request();

-- Purchase cost increase (decision 3) ----------------------------------------------

create function ash_private.on_purchase_line()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  invoice public.purchase_invoices;
  item public.products;
  previous numeric;
  threshold numeric;
begin
  select * into invoice from public.purchase_invoices where id = new.invoice_id;
  if invoice.kind <> 'purchase' then return null; end if;
  -- The latest cost before this invoice.
  select lot.unit_cost into previous from public.stock_lots as lot
    where lot.product_id = new.product_id and lot.operation_id is distinct from invoice.operation_id
    order by lot.received_at desc, lot.sequence desc limit 1;
  if previous is null or previous <= 0 then return null; end if;
  select cost_alert_percent into threshold from public.shop_settings where id = 1;
  if new.unit_cost <= previous * (1 + coalesce(threshold, 5) / 100) then return null; end if;
  select * into item from public.products where id = new.product_id;
  perform ash_private.notify(ash_private.holders('purchasing.manage'), 'cost_increase',
    jsonb_build_object('product', ash_private.product_label(item), 'previous', round(previous, 2),
      'cost', round(new.unit_cost, 2), 'percent', round((new.unit_cost - previous) * 100 / previous, 1),
      'invoice', invoice.number),
    '/workspace/purchasing/invoices/' || invoice.id, 'purchase_line', new.id::text, true);
  return null;
end;
$$;

create trigger purchase_lines_notify after insert on public.purchase_invoice_lines
  for each row execute function ash_private.on_purchase_line();

-- Counts, drawer and custody needing the administrator ---------------------------

create function ash_private.on_count_line()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.counted_quantity is not null and new.counted_quantity is distinct from new.expected_quantity then
    perform ash_private.notify(ash_private.admin_ids(), 'count_difference', '{}'::jsonb,
      '/workspace/inventory/counts/' || new.count_id, 'inventory_count', new.count_id::text, true);
  end if;
  return null;
end;
$$;

create trigger count_lines_notify after update of counted_quantity on public.inventory_count_lines
  for each row execute function ash_private.on_count_line();

create function ash_private.on_cash_discrepancy()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare shift public.cash_shifts;
begin
  select * into shift from public.cash_shifts where id = new.shift_id;
  perform ash_private.notify(ash_private.holders('finance.manage'), 'cash_discrepancy',
    jsonb_build_object('stage', new.stage, 'difference', new.difference, 'shift', shift.number,
      'cashier', ash_private.employee_name(shift.cashier_id)),
    '/workspace/funds/counts', 'cash_discrepancy', new.id::text);
  return null;
end;
$$;

create trigger cash_discrepancies_notify after insert on public.cash_discrepancies
  for each row execute function ash_private.on_cash_discrepancy();

create function ash_private.on_handover()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status <> 'pending' or new.status = 'pending' then return null; end if;
  if new.status = 'confirmed' then
    perform ash_private.notify(array[new.technician_id], 'handover_confirmed',
      jsonb_build_object('number', new.number, 'declared', new.amount_declared, 'received', new.amount_received,
        'by', new.closed_by_name),
      '/workspace/tasks', 'custody_handover', new.id::text);
    if new.amount_received < new.amount_declared then
      perform ash_private.notify(ash_private.holders('finance.manage'), 'custody_review',
        jsonb_build_object('number', new.number, 'technician', new.technician_name,
          'declared', new.amount_declared, 'received', new.amount_received),
        '/workspace/money/handovers', 'custody_handover', new.id::text);
    end if;
  elsif new.closed_by is distinct from new.technician_id then
    perform ash_private.notify(array[new.technician_id], 'handover_declined',
      jsonb_build_object('number', new.number, 'declared', new.amount_declared, 'by', new.closed_by_name,
        'note', new.close_note),
      '/workspace/tasks', 'custody_handover', new.id::text);
  end if;
  return null;
end;
$$;

create trigger custody_handovers_notify after update of status on public.custody_handovers
  for each row execute function ash_private.on_handover();

create function ash_private.on_complaint()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  perform ash_private.notify(ash_private.admin_ids(), 'new_complaint',
    jsonb_build_object('number', new.number, 'customer', (select name from public.customers where id = new.customer_id)),
    '/workspace/customers/complaints', 'complaint', new.id::text);
  return null;
end;
$$;

create trigger complaints_notify after insert on public.customer_complaints
  for each row execute function ash_private.on_complaint();

-- Maintenance ------------------------------------------------------------------

create function ash_private.job_detail(job public.repair_jobs)
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('job', job.number, 'device', job.device_type,
    'customer', (select name from public.customers where id = job.customer_id));
$$;

create function ash_private.on_job_change()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    if new.kind = 'workshop' and new.status in ('repaired', 'not_repaired') then
      perform ash_private.notify(ash_private.holders('repairs.bill'), 'repair_ready',
        ash_private.job_detail(new) || jsonb_build_object('status', new.status),
        '/workspace/maintenance/jobs/' || new.id, 'repair_job', new.id::text);
    elsif new.kind = 'home' and new.status = 'completed' then
      perform ash_private.notify(ash_private.holders('repairs.bill'), 'visit_completed', ash_private.job_detail(new),
        '/workspace/maintenance/jobs/' || new.id, 'repair_job', new.id::text);
    end if;
  end if;
  if new.kind = 'home' and (new.appointment_date, new.window_start, new.window_end)
      is distinct from (old.appointment_date, old.window_start, old.window_end) then
    perform ash_private.notify(array(select technician_id from public.repair_assignments
        where job_id = new.id and status = 'active'), 'visit_rescheduled',
      ash_private.job_detail(new) || jsonb_build_object('date', new.appointment_date, 'from', new.window_start,
        'to', new.window_end),
      '/workspace/maintenance/jobs/' || new.id, 'repair_job', new.id::text);
  end if;
  return null;
end;
$$;

create trigger repair_jobs_notify after update of status, appointment_date, window_start, window_end
  on public.repair_jobs for each row execute function ash_private.on_job_change();

create function ash_private.on_assignment()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare job public.repair_jobs;
begin
  select * into job from public.repair_jobs where id = new.job_id;
  if tg_op = 'INSERT' then
    perform ash_private.notify(array[new.technician_id], 'job_assigned',
      ash_private.job_detail(job) || jsonb_build_object('role', new.role, 'kind', job.kind),
      '/workspace/maintenance/jobs/' || job.id, 'repair_assignment', new.id::text);
  elsif old.status = 'active' and new.status = 'rejected' then
    perform ash_private.notify(ash_private.holders('repairs.assign'), 'assignment_rejected',
      ash_private.job_detail(job) || jsonb_build_object('technician', ash_private.employee_name(new.technician_id),
        'reason', new.end_reason),
      '/workspace/maintenance/jobs/' || job.id, 'repair_assignment', new.id::text);
  elsif old.status = 'active' and new.status = 'removed' and new.end_reason <> 'تغيير الدور' then
    perform ash_private.notify(array[new.technician_id], 'assignment_removed',
      ash_private.job_detail(job) || jsonb_build_object('reason', new.end_reason),
      '/workspace/tasks', 'repair_assignment', new.id::text);
  end if;
  return null;
end;
$$;

create trigger repair_assignments_notify after insert or update of status on public.repair_assignments
  for each row execute function ash_private.on_assignment();

create function ash_private.on_part()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  job public.repair_jobs;
  item public.products;
begin
  select * into job from public.repair_jobs where id = new.job_id;
  select * into item from public.products where id = new.product_id;
  if tg_op = 'INSERT' then
    if new.status = 'requested' then
      perform ash_private.notify(ash_private.holders('inventory.issue_parts'), 'part_requested',
        ash_private.job_detail(job) || jsonb_build_object('product', ash_private.product_label(item),
          'quantity', new.quantity_requested, 'technician', ash_private.employee_name(new.technician_id)),
        '/workspace/maintenance/parts', 'repair_part', new.id::text);
    end if;
    return null;
  end if;
  if old.status = 'requested' and new.status = 'issued' then
    perform ash_private.notify(array[new.technician_id], 'part_issued',
      ash_private.job_detail(job) || jsonb_build_object('product', ash_private.product_label(item),
        'quantity', new.quantity_issued),
      '/workspace/maintenance/jobs/' || job.id || '?tab=parts', 'repair_part', new.id::text);
  end if;
  if new.missing > old.missing and new.missing_settled_at is null then
    perform ash_private.notify(ash_private.holders('finance.manage'), 'missing_part',
      ash_private.job_detail(job) || jsonb_build_object('product', ash_private.product_label(item),
        'quantity', new.missing, 'technician', ash_private.employee_name(new.technician_id),
        'reason', new.missing_reason),
      '/workspace/maintenance/jobs/' || job.id || '?tab=parts', 'repair_part', new.id::text);
  end if;
  return null;
end;
$$;

create trigger repair_parts_notify after insert or update of status, missing on public.repair_parts
  for each row execute function ash_private.on_part();

-- Notification commands --------------------------------------------------------------

-- Marks one notification read and returns where it points.
create function ash_private.open_notification(target bigint)
returns text language plpgsql security definer set search_path = ''
as $$
declare destination text;
begin
  if not ash_private.is_active() then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  update public.notifications set read_at = coalesce(read_at, now())
    where id = target and recipient_id = auth.uid()
    returning link into destination;
  if destination is null then raise exception 'ASH:not_found' using errcode = 'P0001'; end if;
  return destination;
end;
$$;

create function ash_private.mark_notifications_read()
returns integer language plpgsql security definer set search_path = ''
as $$
declare changed integer;
begin
  if not ash_private.is_active() then raise exception 'ASH:forbidden' using errcode = '42501'; end if;
  update public.notifications set read_at = now() where recipient_id = auth.uid() and read_at is null;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

create function ash_private.save_cost_alert_percent(percent numeric)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not (ash_private.has_permission('purchasing.manage') or ash_private.has_permission('finance.manage')) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  if percent is null or percent < 0 or percent > 1000 or percent <> round(percent, 2) then
    raise exception 'ASH:invalid_percent' using errcode = 'P0001';
  end if;
  update public.shop_settings set cost_alert_percent = percent, updated_at = now(), updated_by = auth.uid()
    where id = 1;
end;
$$;

-- Money by Cairo day (one source for the dashboard and the money reports) -----------

create function ash_private.money_by_day(from_date date, to_date date)
returns table (day date, sales numeric, refunds numeric, repair_revenue numeric, sales_cost numeric,
  repair_cost numeric, repair_expenses numeric, commissions numeric, other_expenses numeric)
language sql stable security definer set search_path = ''
as $$
  with bounds as (
    select ash_private.cairo_start(from_date) as starts, ash_private.cairo_start(to_date + 1) as ends
  ), sales as (
    select ash_private.cairo_day(invoice.created_at) as day, sum(invoice.total) as amount
    from public.sales_invoices as invoice, bounds
    where invoice.status = 'final' and invoice.created_at >= bounds.starts and invoice.created_at < bounds.ends
    group by 1
  ), sold_cost as (
    select ash_private.cairo_day(invoice.created_at) as day, sum(cost.quantity * cost.unit_cost) as amount
    from public.sales_invoices as invoice
    join public.sales_invoice_lines as line on line.invoice_id = invoice.id and line.revision = invoice.revision
    join public.sales_line_costs as cost on cost.line_id = line.id, bounds
    where invoice.status = 'final' and invoice.created_at >= bounds.starts and invoice.created_at < bounds.ends
    group by 1
  ), back_cost as (
    -- Units returned to sellable stock take their cost back out of sales cost.
    select ash_private.cairo_day(entry.created_at) as day, sum(unit.quantity * unit.unit_cost) as amount
    from public.sales_returned_units as unit
    join public.sales_return_lines as line on line.id = unit.return_line_id
    join public.sales_returns as entry on entry.id = line.return_id, bounds
    where unit.bucket = 'available' and entry.created_at >= bounds.starts and entry.created_at < bounds.ends
    group by 1
  ), warranty_cost as (
    select ash_private.cairo_day(claim.created_at) as day, sum(cost.quantity * cost.unit_cost) as amount
    from public.warranty_replacement_costs as cost
    join public.warranty_replacements as claim on claim.id = cost.warranty_id, bounds
    where claim.created_at >= bounds.starts and claim.created_at < bounds.ends
    group by 1
  ), refunds as (
    select ash_private.cairo_day(refund.created_at) as day, sum(refund.amount) as amount
    from (
      select created_at, refund_amount as amount from public.sales_returns
      union all
      select created_at, refund_amount from public.warranty_replacements
    ) as refund, bounds
    where refund.created_at >= bounds.starts and refund.created_at < bounds.ends
    group by 1
  ), repairs as (
    select ash_private.cairo_day(invoice.created_at) as day, sum(invoice.total) as amount
    from public.repair_invoices as invoice, bounds
    where invoice.created_at >= bounds.starts and invoice.created_at < bounds.ends
    group by 1
  ), repair_cost as (
    select ash_private.cairo_day(invoice.created_at) as day, sum(cost.quantity * cost.unit_cost) as amount
    from public.repair_invoices as invoice
    join public.repair_invoice_lines as line on line.invoice_id = invoice.id
    join public.repair_invoice_costs as cost on cost.line_id = line.id, bounds
    where invoice.created_at >= bounds.starts and invoice.created_at < bounds.ends
    group by 1
  ), spent as (
    select expense.expense_date as day,
      sum(expense.amount) filter (where expense.job_id is not null) as repair,
      sum(expense.amount) filter (where expense.job_id is null) as other
    from public.expenses as expense
    where expense.expense_date between from_date and to_date
    group by 1
  ), earned as (
    select ash_private.cairo_day(earning.earned_at) as day, sum(earning.amount) as amount
    from public.commission_earnings as earning, bounds
    where earning.earned_at >= bounds.starts and earning.earned_at < bounds.ends
    group by 1
  )
  select days.day::date,
    coalesce(sales.amount, 0)::numeric,
    coalesce(refunds.amount, 0)::numeric,
    coalesce(repairs.amount, 0)::numeric,
    round(coalesce(sold_cost.amount, 0) - coalesce(back_cost.amount, 0) + coalesce(warranty_cost.amount, 0), 2),
    round(coalesce(repair_cost.amount, 0), 2),
    coalesce(spent.repair, 0)::numeric,
    coalesce(earned.amount, 0)::numeric,
    coalesce(spent.other, 0)::numeric
  from generate_series(from_date, to_date, interval '1 day') as days (day)
  left join sales on sales.day = days.day::date
  left join sold_cost on sold_cost.day = days.day::date
  left join back_cost on back_cost.day = days.day::date
  left join warranty_cost on warranty_cost.day = days.day::date
  left join refunds on refunds.day = days.day::date
  left join repairs on repairs.day = days.day::date
  left join repair_cost on repair_cost.day = days.day::date
  left join spent on spent.day = days.day::date
  left join earned on earned.day = days.day::date
  order by 1;
$$;

-- The administrator's dashboard ---------------------------------------------------

create function ash_private.dashboard(from_date date, to_date date)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  costs boolean := ash_private.has_permission('finance.read_costs');
  profits boolean := ash_private.has_permission('finance.read_profits');
  starts timestamptz := ash_private.cairo_start(from_date);
  ends timestamptz := ash_private.cairo_start(to_date + 1);
  money record;
  result jsonb;
begin
  perform ash_private.require_permission('reports.read');
  perform ash_private.check_range(from_date, to_date);
  select sum(sales) as sales, sum(refunds) as refunds, sum(repair_revenue) as repair_revenue,
    sum(sales_cost) as sales_cost, sum(repair_cost) as repair_cost, sum(repair_expenses) as repair_expenses,
    sum(commissions) as commissions, sum(other_expenses) as other_expenses
  into money from ash_private.money_by_day(from_date, to_date);

  result := jsonb_build_object(
    'revenue', money.sales - money.refunds + money.repair_revenue,
    'gross_profit', case when profits then money.sales - money.refunds - money.sales_cost + money.repair_revenue
      - money.repair_cost - money.repair_expenses end,
    'net_profit', case when profits then money.sales - money.refunds - money.sales_cost + money.repair_revenue
      - money.repair_cost - money.repair_expenses - money.commissions - money.other_expenses end,
    'expenses', money.repair_expenses + money.other_expenses,
    'accounts', (select jsonb_object_agg(accounts.account, coalesce((select sum(amount) from public.fund_movements
        where account = accounts.account), 0))
      from (values ('cash'), ('bank_transfer'), ('instapay'), ('wallet'), ('custody')) as accounts (account)),
    'balance', (select coalesce(sum(amount), 0) from public.fund_movements),
    'receivables', (select coalesce(sum(balance), 0) from public.repair_invoice_balances where balance > 0),
    'payables', (select coalesce(sum(payable_change), 0) from public.supplier_ledger),
    'supplier_credit', (select coalesce(sum(credit_change), 0) from public.supplier_ledger),
    'stock_value', case when costs then (select round(coalesce(sum(quantity_available * unit_cost), 0), 2)
      from public.stock_lots) end,
    'low_stock', (select count(*) from public.products as item where item.active and item.low_stock_threshold is not null
      and ash_private.available_quantity(item.id) <= item.low_stock_threshold),
    'active_jobs', (select count(*) from public.repair_jobs where kind = 'workshop'
      and status in ('received', 'under_repair')),
    'completed_jobs', (select count(distinct event.job_id) from public.repair_job_events as event
      where event.kind = 'status' and event.to_status in ('repaired', 'completed')
        and event.occurred_at >= starts and event.occurred_at < ends),
    'ready', (select count(*) from public.repair_jobs where kind = 'workshop' and status in ('repaired', 'not_repaired')),
    'home_visits', (select count(*) from public.repair_jobs where kind = 'home' and status <> 'cancelled'
      and appointment_date between from_date and to_date),
    'open_visits', (select count(*) from public.repair_jobs where kind = 'home' and status in ('booked', 'in_progress')),
    'custody', (select coalesce(sum(amount), 0) from public.fund_movements where account = 'custody'),
    'parts_out', (select count(*) from public.repair_parts where status = 'issued'
      and quantity_issued - consumed - returned - damaged - missing > 0),
    'open_complaints', (select count(*) from public.customer_complaints where status in ('open', 'in_progress')),
    'summary', jsonb_build_object(
      'sales_count', (select count(*) from public.sales_invoices where status = 'final'
        and created_at >= starts and created_at < ends),
      'sales_total', money.sales,
      'repair_count', (select count(*) from public.repair_invoices where created_at >= starts and created_at < ends),
      'repair_total', money.repair_revenue,
      'refunds', money.refunds,
      'returns_count', (select count(*) from public.sales_returns where created_at >= starts and created_at < ends)
        + (select count(*) from public.warranty_replacements where created_at >= starts and created_at < ends),
      'new_jobs', (select count(*) from public.repair_jobs where created_at >= starts and created_at < ends),
      'delivered', (select count(distinct job_id) from public.repair_job_events
        where kind in ('delivered', 'delivered_with_debt') and occurred_at >= starts and occurred_at < ends),
      -- Debt collected after the invoice: money in, no revenue.
      'debt_collected', (select coalesce(sum(payment.amount), 0) from public.repair_payments as payment
        join public.repair_invoices as invoice on invoice.id = payment.invoice_id
        where payment.kind = 'payment' and payment.operation_id <> invoice.operation_id
          and payment.created_at >= starts and payment.created_at < ends),
      'expenses_count', (select count(*) from public.expenses where expense_date between from_date and to_date),
      -- Handovers move money between accounts and are left out.
      'money_in', (select coalesce(sum(amount), 0) from public.fund_movements where amount > 0
        and kind <> 'custody_handover' and occurred_at >= starts and occurred_at < ends),
      'money_out', (select coalesce(-sum(amount), 0) from public.fund_movements where amount < 0
        and kind <> 'custody_handover' and occurred_at >= starts and occurred_at < ends)));
  return result;
end;
$$;

-- Reports --------------------------------------------------------------------------

-- Every report: rows as JSON for the screen, Excel and the print page, so all
-- three show the same figures. Cost and profit keys are null without
-- finance.read_costs / finance.read_profits.
-- filters: {employee, supplier, product, technician, status, method, kind, q}
create function ash_private.report(report_key text, from_date date, to_date date, filters jsonb)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  costs boolean := ash_private.has_permission('finance.read_costs');
  profits boolean := ash_private.has_permission('finance.read_profits');
  starts timestamptz;
  ends timestamptz;
  f_employee uuid;
  f_supplier uuid;
  f_product uuid;
  f_technician uuid;
  f_status text := nullif(btrim(filters ->> 'status'), '');
  f_method text := nullif(btrim(filters ->> 'method'), '');
  f_kind text := nullif(btrim(filters ->> 'kind'), '');
  f_query text := nullif(btrim(filters ->> 'q'), '');
  result jsonb;
begin
  if report_key is null or not exists (select from public.permissions where code = 'reports.' || report_key) then
    raise exception 'ASH:not_found' using errcode = 'P0001';
  end if;
  perform ash_private.require_permission('reports.' || report_key);
  perform ash_private.check_range(from_date, to_date);
  if filters is not null and jsonb_typeof(filters) <> 'object' then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end if;
  begin
    f_employee := nullif(filters ->> 'employee', '')::uuid;
    f_supplier := nullif(filters ->> 'supplier', '')::uuid;
    f_product := nullif(filters ->> 'product', '')::uuid;
    f_technician := nullif(filters ->> 'technician', '')::uuid;
  exception when invalid_text_representation then
    raise exception 'ASH:invalid' using errcode = 'P0001';
  end;
  if length(f_query) > 100 then raise exception 'ASH:invalid' using errcode = 'P0001'; end if;
  starts := ash_private.cairo_start(from_date);
  ends := ash_private.cairo_start(to_date + 1);

  case report_key
  when 'sales' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.number), '[]') into result from (
      select invoice.id, invoice.number, invoice.created_at, invoice.cashier_name, invoice.customer_name,
        invoice.status, invoice.discount, invoice.total,
        case when costs then sold.cost end as cost,
        case when profits and invoice.status = 'final' then invoice.total - sold.cost end as profit
      from public.sales_invoices as invoice
      cross join lateral (select round(coalesce(sum(cost.quantity * cost.unit_cost), 0), 2) as cost
        from public.sales_invoice_lines as line join public.sales_line_costs as cost on cost.line_id = line.id
        where line.invoice_id = invoice.id and line.revision = invoice.revision) as sold
      where invoice.created_at >= starts and invoice.created_at < ends
        and (f_employee is null or invoice.cashier_id = f_employee)
        and (case coalesce(f_status, 'final') when 'all' then true else invoice.status = coalesce(f_status, 'final') end)
    ) as r;

  when 'purchases' then
    -- Purchase amounts are purchase costs.
    select coalesce(jsonb_agg(to_jsonb(r) order by r.invoice_date, r.number), '[]') into result from (
      select invoice.id, invoice.number, invoice.invoice_date, invoice.status,
        coalesce(supplier.name, invoice.supplier_label) as supplier,
        invoice.supplier_invoice_number,
        case when costs then invoice.items_total end as items_total,
        case when costs then invoice.discount end as discount,
        case when costs then invoice.transport_cost + invoice.shipping_cost end as freight,
        case when costs then invoice.total end as total
      from public.purchase_invoices as invoice
      left join public.suppliers as supplier on supplier.id = invoice.supplier_id
      where invoice.kind = 'purchase' and invoice.invoice_date between from_date and to_date
        and (f_supplier is null or invoice.supplier_id = f_supplier)
        and (f_status is null or invoice.status = f_status)
    ) as r;

  when 'inventory' then
    -- Current stock; the dates do not apply.
    select coalesce(jsonb_agg(to_jsonb(r) order by r.name), '[]') into result from (
      select item.id, item.sku, ash_private.product_label(item) as name, unit.name as unit_name,
        coalesce(sum(lot.quantity_available), 0) as available, coalesce(sum(lot.quantity_damaged), 0) as damaged,
        item.low_stock_threshold as threshold,
        case when costs then round(coalesce(sum(lot.quantity_available * lot.unit_cost), 0), 2) end as stock_value
      from public.products as item
      join public.units as unit on unit.id = item.base_unit_id
      left join public.stock_lots as lot on lot.product_id = item.id
      where item.active and (f_query is null or item.name ilike '%' || f_query || '%' or item.sku ilike f_query || '%')
      group by item.id, unit.name
    ) as r;

  when 'valuation' then
    perform ash_private.require_permission('finance.read_costs');
    select coalesce(jsonb_agg(to_jsonb(r) order by r.stock_value desc, r.name), '[]') into result from (
      select item.id, item.sku, ash_private.product_label(item) as name, unit.name as unit_name,
        sum(lot.quantity_available) as available,
        round(sum(lot.quantity_available * lot.unit_cost) / nullif(sum(lot.quantity_available), 0), 2) as average_cost,
        round(sum(lot.quantity_available * lot.unit_cost), 2) as stock_value,
        round(sum(lot.quantity_damaged * lot.unit_cost), 2) as damaged_value
      from public.products as item
      join public.units as unit on unit.id = item.base_unit_id
      join public.stock_lots as lot on lot.product_id = item.id
      group by item.id, unit.name
      having sum(lot.quantity_available) > 0 or sum(lot.quantity_damaged) > 0
    ) as r;

  when 'movements' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.occurred_at, r.id), '[]') into result from (
      select movement.id, movement.occurred_at, ash_private.product_label(item) as product, movement.kind,
        movement.bucket, movement.quantity, unit.name as unit_name,
        case when costs then movement.unit_cost end as unit_cost,
        case when costs then round(movement.quantity * movement.unit_cost, 2) end as value,
        employee.display_name as actor_name, coalesce(movement.note, movement.reason) as note
      from public.inventory_movements as movement
      join public.products as item on item.id = movement.product_id
      join public.units as unit on unit.id = item.base_unit_id
      left join public.employees as employee on employee.id = movement.actor_id
      where movement.occurred_at >= starts and movement.occurred_at < ends
        and (f_product is null or movement.product_id = f_product)
        and (f_kind is null or movement.kind = f_kind)
    ) as r;

  when 'low_stock' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.available - r.threshold, r.name), '[]') into result from (
      select item.id, item.sku, ash_private.product_label(item) as name, unit.name as unit_name,
        ash_private.available_quantity(item.id) as available, item.low_stock_threshold as threshold,
        (select count(*) from public.product_requests as request
          where request.product_id = item.id and request.status = 'waiting') as waiting_requests
      from public.products as item
      join public.units as unit on unit.id = item.base_unit_id
      where item.active and item.low_stock_threshold is not null
        and ash_private.available_quantity(item.id) <= item.low_stock_threshold
    ) as r;

  when 'damaged' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.occurred_at, r.id), '[]') into result from (
      select movement.id, movement.occurred_at, ash_private.product_label(item) as product, movement.kind,
        movement.quantity, unit.name as unit_name,
        case when costs then round(movement.quantity * movement.unit_cost, 2) end as value,
        employee.display_name as actor_name, coalesce(movement.note, movement.reason) as note
      from public.inventory_movements as movement
      join public.products as item on item.id = movement.product_id
      join public.units as unit on unit.id = item.base_unit_id
      left join public.employees as employee on employee.id = movement.actor_id
      where movement.bucket = 'damaged' and movement.occurred_at >= starts and movement.occurred_at < ends
        and (f_product is null or movement.product_id = f_product)
    ) as r;

  when 'maintenance', 'home_service' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.day, r.number), '[]') into result from (
      select job.id, job.number,
        case when job.kind = 'home' then job.appointment_date else ash_private.cairo_day(job.created_at) end as day,
        job.window_start, job.window_end, customer.name as customer, customer.phone, job.device_type,
        job.address_text, job.status, technician.display_name as technician,
        coalesce((select sum(invoice.total) from public.repair_invoices as invoice where invoice.job_id = job.id), 0)
          as invoiced,
        coalesce((select sum(balance) from public.repair_invoice_balances as owed where owed.job_id = job.id), 0)
          as balance
      from public.repair_jobs as job
      join public.customers as customer on customer.id = job.customer_id
      left join public.employees as technician on technician.id = job.main_technician_id
      where job.kind = case report_key when 'maintenance' then 'workshop' else 'home' end
        and case when job.kind = 'home' then job.appointment_date between from_date and to_date
          else job.created_at >= starts and job.created_at < ends end
        and (f_status is null or job.status = f_status)
        and (f_technician is null or job.main_technician_id = f_technician or exists (
          select from public.repair_assignments as assignment where assignment.job_id = job.id
            and assignment.technician_id = f_technician and assignment.status = 'active'))
    ) as r;

  when 'revenue' then
    select coalesce(jsonb_agg(jsonb_build_object('day', money.day, 'sales', money.sales, 'refunds', money.refunds,
      'net_sales', money.sales - money.refunds, 'repair_revenue', money.repair_revenue,
      'revenue', money.sales - money.refunds + money.repair_revenue) order by money.day), '[]')
    into result from ash_private.money_by_day(from_date, to_date) as money;

  when 'gross_profit' then
    perform ash_private.require_permission('finance.read_profits');
    select coalesce(jsonb_agg(jsonb_build_object('day', money.day, 'net_sales', money.sales - money.refunds,
      'sales_cost', money.sales_cost, 'repair_revenue', money.repair_revenue, 'repair_cost', money.repair_cost,
      'repair_expenses', money.repair_expenses,
      'gross_profit', money.sales - money.refunds - money.sales_cost + money.repair_revenue - money.repair_cost
        - money.repair_expenses) order by money.day), '[]')
    into result from ash_private.money_by_day(from_date, to_date) as money;

  when 'net_profit' then
    perform ash_private.require_permission('finance.read_profits');
    select coalesce(jsonb_agg(jsonb_build_object('day', money.day,
      'revenue', money.sales - money.refunds + money.repair_revenue,
      'costs', money.sales_cost + money.repair_cost,
      'gross_profit', money.sales - money.refunds - money.sales_cost + money.repair_revenue - money.repair_cost
        - money.repair_expenses,
      'commissions', money.commissions, 'other_expenses', money.other_expenses,
      'net_profit', money.sales - money.refunds - money.sales_cost + money.repair_revenue - money.repair_cost
        - money.repair_expenses - money.commissions - money.other_expenses) order by money.day), '[]')
    into result from ash_private.money_by_day(from_date, to_date) as money;

  when 'expenses' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.expense_date, r.number), '[]') into result from (
      select expense.id, expense.number, expense.expense_date, expense.description, expense.method, expense.amount,
        employee.display_name as employee_name, job.number as job_number, job.id as job_id,
        recorder.display_name as recorded_by_name
      from public.expenses as expense
      join public.employees as employee on employee.id = expense.employee_id
      join public.employees as recorder on recorder.id = expense.recorded_by
      left join public.repair_jobs as job on job.id = expense.job_id
      where expense.expense_date between from_date and to_date
        and (f_employee is null or expense.employee_id = f_employee)
        and (f_method is null or expense.method = f_method)
    ) as r;

  when 'receivables' then
    -- What customers owe now, on invoices issued in the range.
    select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.number), '[]') into result from (
      select owed.invoice_id as id, owed.job_id, owed.number, owed.created_at, customer.name as customer,
        customer.phone, owed.total, owed.paid, owed.balance
      from public.repair_invoice_balances as owed
      join public.customers as customer on customer.id = owed.customer_id
      where owed.balance > 0 and owed.created_at < ends
        and (filters ->> 'all_dates' = 'true' or owed.created_at >= starts)
        and (f_query is null or customer.name ilike '%' || f_query || '%' or customer.phone like f_query || '%')
    ) as r;

  when 'payables' then
    -- Supplier balances now.
    select coalesce(jsonb_agg(to_jsonb(r) order by r.payable desc, r.name), '[]') into result from (
      select supplier.id, supplier.name, supplier.phone,
        coalesce(sum(entry.payable_change), 0) as payable, coalesce(sum(entry.credit_change), 0) as credit,
        (select count(*) from public.purchase_invoices as invoice
          where invoice.supplier_id = supplier.id and invoice.status = 'unpaid') as unpaid_invoices
      from public.suppliers as supplier
      left join public.supplier_ledger as entry on entry.supplier_id = supplier.id
      group by supplier.id
      having coalesce(sum(entry.payable_change), 0) <> 0 or coalesce(sum(entry.credit_change), 0) <> 0
    ) as r;

  when 'supplier_statement' then
    if f_supplier is null then raise exception 'ASH:supplier_required' using errcode = 'P0001'; end if;
    select coalesce(jsonb_agg(to_jsonb(r) order by r.position, r.occurred_at, r.id), '[]') into result from (
      select 0 as position, 0::bigint as id, starts as occurred_at, 'opening' as kind,
        null::text as document_type, null::uuid as document_id, null::text as note,
        coalesce(sum(entry.payable_change), 0) as payable_change, coalesce(sum(entry.credit_change), 0) as credit_change,
        0::numeric as money, coalesce(sum(entry.payable_change), 0) as payable_balance,
        coalesce(sum(entry.credit_change), 0) as credit_balance
      from public.supplier_ledger as entry where entry.supplier_id = f_supplier and entry.occurred_at < starts
      union all
      select 1, entry.id, entry.occurred_at, entry.kind, entry.document_type, entry.document_id, entry.note,
        entry.payable_change, entry.credit_change, entry.money,
        sum(entry.payable_change) over (order by entry.occurred_at, entry.id) + coalesce((select sum(payable_change)
          from public.supplier_ledger where supplier_id = f_supplier and occurred_at < starts), 0),
        sum(entry.credit_change) over (order by entry.occurred_at, entry.id) + coalesce((select sum(credit_change)
          from public.supplier_ledger where supplier_id = f_supplier and occurred_at < starts), 0)
      from public.supplier_ledger as entry
      where entry.supplier_id = f_supplier and entry.occurred_at >= starts and entry.occurred_at < ends
    ) as r;

  when 'custody' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.occurred_at, r.id), '[]') into result from (
      select movement.id, movement.occurred_at, employee.display_name as technician, movement.kind, movement.amount,
        movement.note, actor.display_name as actor_name
      from public.fund_movements as movement
      join public.employees as employee on employee.id = movement.custodian_id
      left join public.employees as actor on actor.id = movement.actor_id
      where movement.account = 'custody' and movement.occurred_at >= starts and movement.occurred_at < ends
        and (f_technician is null or movement.custodian_id = f_technician)
    ) as r;

  when 'parts_custody' then
    -- Parts still with technicians or missing and not settled, now.
    select coalesce(jsonb_agg(to_jsonb(r) order by r.technician, r.job_number), '[]') into result from (
      select part.id, employee.display_name as technician, job.id as job_id, job.number as job_number,
        ash_private.product_label(item) as product, unit.name as unit_name, part.quantity_issued as issued,
        part.consumed, part.returned, part.return_pending,
        part.quantity_issued - part.consumed - part.returned - part.return_pending - part.damaged - part.missing
          as with_technician,
        part.missing, part.issued_at,
        case when costs then round((part.quantity_issued - part.consumed - part.returned - part.damaged - part.missing)
          * coalesce((select sum(pl.quantity * pl.unit_cost) / nullif(sum(pl.quantity), 0)
            from public.repair_part_lots as pl where pl.part_id = part.id), 0), 2) end as value
      from public.repair_parts as part
      join public.employees as employee on employee.id = part.technician_id
      join public.repair_jobs as job on job.id = part.job_id
      join public.products as item on item.id = part.product_id
      join public.units as unit on unit.id = item.base_unit_id
      where part.status = 'issued'
        and (part.quantity_issued - part.consumed - part.returned - part.damaged - part.missing > 0
          or part.missing > 0 and part.missing_settled_at is null)
        and (f_technician is null or part.technician_id = f_technician)
    ) as r;

  when 'returns' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at, r.number), '[]') into result from (
      select entry.id, 'return' as kind, entry.number, entry.created_at, invoice.id as invoice_id,
        invoice.number as invoice_number, entry.refund_amount as amount, entry.refund_method as method,
        entry.created_by_name, entry.reason, entry.late
      from public.sales_returns as entry join public.sales_invoices as invoice on invoice.id = entry.invoice_id
      where entry.created_at >= starts and entry.created_at < ends
        and (f_employee is null or entry.created_by = f_employee)
      union all
      select claim.id, 'warranty_' || claim.outcome, claim.number, claim.created_at, invoice.id, invoice.number,
        claim.refund_amount, claim.refund_method, claim.created_by_name, claim.fault, false
      from public.warranty_replacements as claim join public.sales_invoices as invoice on invoice.id = claim.invoice_id
      where claim.created_at >= starts and claim.created_at < ends
        and (f_employee is null or claim.created_by = f_employee)
    ) as r
    where f_kind is null or r.kind = f_kind or (f_kind = 'warranty' and r.kind like 'warranty_%');

  when 'commissions' then
    select coalesce(jsonb_agg(to_jsonb(r) order by r.occurred_at, r.kind), '[]') into result from (
      select earning.id::text as id, 'earned' as kind, earning.earned_at as occurred_at,
        employee.display_name as employee_name, earning.source_type, earning.source_id, earning.source_number,
        earning.base_amount, earning.share_percent, earning.rate_percent, earning.amount
      from public.commission_earnings as earning join public.employees as employee on employee.id = earning.employee_id
      where earning.earned_at >= starts and earning.earned_at < ends
        and (f_employee is null or earning.employee_id = f_employee)
      union all
      select payment.id::text, 'paid', payment.paid_at, employee.display_name, null, null, null, null, null, null,
        payment.amount
      from public.commission_payments as payment join public.employees as employee on employee.id = payment.employee_id
      where payment.paid_at >= starts and payment.paid_at < ends
        and (f_employee is null or payment.employee_id = f_employee)
    ) as r
    where f_kind is null or r.kind = f_kind;

  when 'employees' then
    -- What went through each employee's hands; no ranking.
    select coalesce(jsonb_agg(to_jsonb(r) order by r.display_name), '[]') into result from (
      select employee.id, employee.display_name, employee.role, employee.active,
        (select coalesce(sum(total), 0) from public.sales_invoices where cashier_id = employee.id and status = 'final'
          and created_at >= starts and created_at < ends) as sales_total,
        (select coalesce(sum(total), 0) from public.repair_invoices where cashier_id = employee.id
          and created_at >= starts and created_at < ends) as repair_invoices_total,
        (select coalesce(sum(amount), 0) from public.repair_payments where collected_by = employee.id
          and kind in ('deposit', 'payment') and created_at >= starts and created_at < ends) as collected,
        (select coalesce(sum(refund_amount), 0) from public.sales_returns where created_by = employee.id
          and created_at >= starts and created_at < ends)
          + (select coalesce(sum(refund_amount), 0) from public.warranty_replacements where created_by = employee.id
          and created_at >= starts and created_at < ends) as refunds,
        (select coalesce(sum(amount), 0) from public.expenses where recorded_by = employee.id
          and expense_date between from_date and to_date) as expenses_recorded,
        (select coalesce(sum(amount), 0) from public.commission_earnings where employee_id = employee.id
          and earned_at >= starts and earned_at < ends) as commission_earned,
        (select coalesce(sum(amount), 0) from public.commission_payments where employee_id = employee.id
          and paid_at >= starts and paid_at < ends) as commission_paid,
        ash_private.custody_of(employee.id) as custody_now
      from public.employees as employee
      where (f_employee is null or employee.id = f_employee)
        and (employee.active or exists (select from public.fund_movements where actor_id = employee.id
          and occurred_at >= starts and occurred_at < ends))
    ) as r;

  else
    raise exception 'ASH:not_found' using errcode = 'P0001';
  end case;
  return result;
end;
$$;

-- Names for the report filters (employees, technicians, suppliers).
create function ash_private.report_filters()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select from public.permissions as permission
      where permission.code like 'reports.%' and ash_private.has_permission(permission.code)) then
    raise exception 'ASH:forbidden' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'employees', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', display_name, 'role', role,
      'active', active) order by active desc, display_name), '[]') from public.employees),
    'suppliers', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name) order by name), '[]')
      from public.suppliers),
    'products', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name || coalesce(' ' || variant_label, ''))
      order by name), '[]') from public.products where active));
end;
$$;

-- Existing state: items already at or below their threshold were visible on
-- the home screen before notifications existed; they are not announced now.
insert into ash_private.low_stock_flags (product_id)
select item.id from public.products as item
where item.active and item.low_stock_threshold is not null
  and ash_private.available_quantity(item.id) <= item.low_stock_threshold
on conflict do nothing;
update public.product_requests as request set stock_notified = true
where request.status = 'waiting' and request.product_id is not null
  and ash_private.available_quantity(request.product_id) > 0;

-- Row-level security ----------------------------------------------------------

alter table public.notifications enable row level security;
alter table ash_private.low_stock_flags enable row level security;
create policy notification_read on public.notifications for select to authenticated
  using (recipient_id = (select auth.uid()));
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;
revoke all on ash_private.low_stock_flags from public, anon, authenticated;

-- Public wrappers ---------------------------------------------------------------

create function public.open_notification(target bigint)
returns text language sql security invoker set search_path = ''
as $$ select ash_private.open_notification(target); $$;
create function public.mark_notifications_read()
returns integer language sql security invoker set search_path = ''
as $$ select ash_private.mark_notifications_read(); $$;
create function public.save_cost_alert_percent(percent numeric)
returns void language sql security invoker set search_path = ''
as $$ select ash_private.save_cost_alert_percent(percent); $$;
create function public.dashboard(from_date date, to_date date)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select ash_private.dashboard(from_date, to_date); $$;
create function public.report(report_key text, from_date date, to_date date, filters jsonb)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select ash_private.report(report_key, from_date, to_date, filters); $$;
create function public.report_filters()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select ash_private.report_filters(); $$;

-- Internal helpers and trigger functions: no direct calls.
revoke all on function ash_private.cairo_start(date), ash_private.cairo_day(timestamptz),
  ash_private.check_range(date, date), ash_private.holders(text), ash_private.admin_ids(),
  ash_private.notify(uuid[], text, jsonb, text, text, text, boolean), ash_private.product_label(public.products),
  ash_private.check_low_stock(public.products, numeric), ash_private.check_requests(public.products, numeric),
  ash_private.on_stock_change(), ash_private.on_threshold_change(), ash_private.before_request(),
  ash_private.on_purchase_line(), ash_private.on_count_line(), ash_private.on_cash_discrepancy(),
  ash_private.on_handover(), ash_private.on_complaint(), ash_private.job_detail(public.repair_jobs),
  ash_private.on_job_change(), ash_private.on_assignment(), ash_private.on_part(),
  ash_private.money_by_day(date, date)
  from public, anon, authenticated;

revoke all on function ash_private.open_notification(bigint), ash_private.mark_notifications_read(),
  ash_private.save_cost_alert_percent(numeric), ash_private.dashboard(date, date),
  ash_private.report(text, date, date, jsonb), ash_private.report_filters()
  from public, anon, authenticated;
grant execute on function ash_private.open_notification(bigint), ash_private.mark_notifications_read(),
  ash_private.save_cost_alert_percent(numeric), ash_private.dashboard(date, date),
  ash_private.report(text, date, date, jsonb), ash_private.report_filters()
  to authenticated;

revoke all on function public.open_notification(bigint), public.mark_notifications_read(),
  public.save_cost_alert_percent(numeric), public.dashboard(date, date), public.report(text, date, date, jsonb),
  public.report_filters()
  from public, anon, authenticated;
grant execute on function public.open_notification(bigint), public.mark_notifications_read(),
  public.save_cost_alert_percent(numeric), public.dashboard(date, date), public.report(text, date, date, jsonb),
  public.report_filters()
  to authenticated;
