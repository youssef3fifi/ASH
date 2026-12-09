# Phase 6 — Customer and maintenance management

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 14, 16–22, 24, 27–31.

## Business review

Follow a repair whose price rises after the first customer conversation. Identify who obtains approval, where staff record it, and how the cashier sees the revised charges and deposit. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

### Business review on 9 December 2026

ASH confirmed these answers before the phase started. They are rows in the [decision record](../DECISIONS.md).

1. Technicians sign in on their own phones and work their jobs from «مهامي». The cashier can record diagnosis, parts and updates for a technician; the history shows the cashier as the one who did it.
2. When the price goes above what the customer was told, whoever talks to the customer records the new price, ticks «العميل وافق» and writes a short note. The higher charge cannot be saved without that. Who and when are logged.
3. Parts are issued to technicians, and unused returns confirmed, by the administrator and the cashier, plus any employee given `inventory.issue_parts` (for example a storekeeper).
4. Default workshop and home inspection fees are set in the maintenance settings, filled in on each new job and editable per job.
5. The cashier may deliver a device with money still owed, without an administrator code. Delivery with a balance is always logged, and the balance is customer debt on the customer page and the home screen.

Unchanged defaults: the administrator decides any refund after a cancelled job with a deposit; the administrator settles missing parts (no automatic deduction); technician cash handover to the drawer is Phase 7, while Phase 6 records technician cash as custody and electronic payments in the company accounts.

## Entry criteria

POS invoicing, customer identification, custody movements and payment allocation interfaces are defined.

## Deliverables

- Customers.
- Customer addresses.
- Workshop requests.
- Home service requests.
- Technician assignments.
- Diagnostics.
- Spare parts custody.
- Maintenance invoicing.
- Deposits.
- Partial payments.
- Customer receivables.

Add customer addresses, complaints and product requests. Track home and workshop status histories, assignments, rescheduling, rejections, diagnosis, customer approval of increases, parts requests and cashier sign-off. Preserve home history on workshop transfer.

## Acceptance checks

- Issue an older lot to a technician, receive a newer lot, then finalize the repair. Use issued cost exactly once and return unused units only after confirmation.
- Apply a deposit and partial payment. A mixed invoice can leave only maintenance debt. Reopening a delivered job retains the original invoice and records new charges separately.
- Verify technician cash enters custody and electronic payments reach the company account. Complete handover testing in Phase 7.

## Phase handoff

Reconcile issued, consumed, returned, missing and damaged parts per job. Keep payment status independent of delivery.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

## Implemented on 9 December 2026

Branch `phase-6-customer-and-maintenance` (from `phase-5-hands-on-fixes`), uncommitted for ASH.

### Database

- [Phase 6 migration](../../supabase/migrations/20261209173653_phase_6_customer_and_maintenance.sql) (applied on development as version 20261209173653): customer notes and addresses; complaints with status history; product requests; repair jobs for the workshop and home visits with a per-kind status check; assignments (one main technician plus helpers, with rejected and removed rows kept); the job event history; repair invoices sharing the company invoice counter, their lines and lot costs; parts custody tied to the issued lots; repair payments (deposit, payment, refund); a `custody` fund account per technician; the `repair_invoice_balances` view, which always derives the balance from payments.
- Commands run as security-definer functions behind security-invoker wrappers, with row locks and idempotency keys on every money and stock command. Row security: technicians read only jobs they are actively assigned to and their customers; lot costs (`repair_part_lots`, `repair_invoice_costs`) need `finance.read_costs`. No new permission codes: the Phase 2 repair, inventory and finance permissions cover the phase.
- [Repair staff names](../../supabase/migrations/20261209174248_phase_6_repair_staff.sql): `repair_staff()` returns only id, name, role and active flag, so cashiers can assign technicians and read the job history.
- [SQL acceptance test](../../supabase/tests/phase_6_maintenance.sql) passed on development: an older lot issued, a newer lot received, and finalization costs the issued lot exactly once; unused return only after confirmation, back to the original lot; deposit plus partial payment; a mixed invoice whose debt is only on the repair; reopening keeps the original invoice and bills new charges separately; technician cash goes to custody and InstaPay to the company account; consumption never exceeds issued; plus duplicate phones, home-visit reschedule and transfer, refunds, assignment rejection and missing-part settlement, and a ledger reconciliation.

### Screens

- «الصيانة»: workshop (open, ready for delivery, delivered, cancelled), home visits by appointment, new request (customer search or new customer with a duplicate-phone warning), parts with technicians (issue, reject, confirm returns, cash held by technicians), settings (inspection fees, administrator).
- Job page tabs: details (status steps, transfer, delivery, reopening, reschedule, diagnosis, price with customer approval, technicians), parts (request, issue, record usage, confirm return, settle missing), money (deposits, invoices, payments, refunds by the administrator), history.
- Billing page: charges, part prices, products sold on the same invoice, cash and one other method, live totals, the deposit and the debt left on the repair. Repair invoice page with debt collection and a thermal receipt at `/receipt/repair/[id]`.
- «العملاء»: list and search, new customer, customer page (repairs and balance with collection, details and addresses, complaints, product requests with «وصل المخزن» when stock arrives), debts, complaints and product requests lists.
- «مهامي» for technicians (phone first): their visits and workshop jobs, parts and cash they hold.
- Cashier screen links to repair billing and debt collection. Home: ready for delivery, open home visits and money customers owe (up to four numbers, so the administrator's purchasing numbers moved to the purchasing page), and a banner when a requested item arrives. Funds show technician custody and the repair fund kinds.

### Checks

Type checking, lint, 67 unit tests (15 new for repair rules and the billing payload), the production build, 26 browser tests in Edge (15 new signed-out checks) and the SQL acceptance test passed. A signed-in run as the development cashier at 375 px (new customer and job, start and finish repair, price, deposit, invoice with part payment, delivery with debt, debt in the list, collection) passed 23 of 23 checks with no sideways scrolling. It left one test customer («عميل تجربة …»), one job and its invoice on development. The Supabase security advisor shows no Phase 6 findings.

### Assumptions to confirm

- A transferred home visit's parts and deposits are billed on the workshop job; the visit's own charges become zero.
- Starting work accepts an assignment; rejecting needs a reason.
- A damaged custody part is recorded only; it is not moved into damaged stock.
- Products on a repair invoice use the retail price; a price below the minimum needs `sales.below_minimum` (no administrator-code flow on the billing page).
- Billing and collection do not require an open shift; the shift is recorded when one is open.
- Repair invoices cannot be cancelled in Phase 6.
- A new customer typed on the new-request page is saved before the job; a retry after a lost response could save the customer twice.

## Reference documents

[Maintenance Workflow](../MAINTENANCE_WORKFLOW.md) · [Inventory Rules](../INVENTORY_RULES.md) · [Financial Rules](../FINANCIAL_RULES.md)
