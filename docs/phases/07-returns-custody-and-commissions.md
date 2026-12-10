# Phase 7 — Returns, custody and commissions

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 20–25, 28–31, 34.

## Business review

Use a fully collected job that earned commission before a customer returned a part. Trace the refund, the condition of the returned part and how the administrator sees the existing commission. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

## Entry criteria

Original invoices, cost allocations and maintenance payments are available. Approve warranty rules and employee commission agreements.

## Deliverables

- Sales returns.
- Warranty replacements.
- Refunds.
- Technician financial custody.
- Commission rules.
- Commission eligibility.
- Commission settlements.
- Expenses.
- Owner transactions.

Post returns against original line quantities, discounts and costs. Record refunds, serial replacements, cashier-confirmed custody transfers, expenses, owner movements and commission earnings and settlements.

## Acceptance checks

- Submit a partial return twice and reject any excess over the original line. Keep damaged stock unavailable for sale.
- Hand over EGP 500 from technician cash custody. Drawer rises by 500, custody falls by 500, and unified funds and revenue are unchanged.
- Fully collect an invoice twice and earn commission once. Cancel it later and preserve the earned record.

## Phase handoff

Reconcile custody, refunds, commission earnings and settlements to source documents and actors.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

## Implemented on 10 December 2026

Branch `phase-7-returns-custody-and-commissions` (from `origin/main` 35a4a73). Not committed: ASH commits.

### Business answers (Eslam, 9 December 2026)

1. Technicians and the cashier earn commission.
2. A technician earns their own % of the labor and inspection lines of a fully paid repair invoice. Parts are excluded. The main technician takes 100% unless the administrator sets a split.
3. The cashier earns their own % of each fully paid sales invoice they rang up, after discount.
4. The cashier may return within 14 days. After that, only the administrator or anyone granted `sales.return_late`.
5. The repair warranty has a default number of days in settings. It is printed on the repair invoice and can be changed on each job.
6. A cash handover starts with the technician. The cashier confirms the amount actually received, and the rest stays in custody.

### Database

[Phase 7 migration](../../supabase/migrations/20261209222413_phase_7_returns_custody_and_commissions.sql), applied on development as version 20261209222413.

**Tables:**

- `custody_handovers`: one pending handover per technician.
- `expenses` and `owner_transactions`.
- `sales_returns` and their lines.
- `warranty_replacements`, with the lots each replacement left.
- `sales_returned_units`: the lot and cost of every unit that came back.
- `compensation_plans`: append-only. The latest row is the current plan.
- `repair_commission_splits`.
- `commission_earnings`: unique per employee and source invoice.
- `commission_payments`.

**Columns and permission:**

- `shop_settings.repair_warranty_days`, `repair_jobs.warranty_days` and `repair_invoices.warranty_days`.
- New permission `sales.return_late`, held by the administrator by default.

**Fund kinds:** `custody_handover`, `expense`, `owner_withdrawal`, `sale_refund`, `warranty_refund` and `commission_payment`.

**Stock kinds:** `warranty_return` and `warranty_replacement`.

**Commands:** security-definer functions with idempotency keys and row locks, behind security-invoker wrappers:

- `start_custody_handover`, `confirm_custody_handover` and `cancel_custody_handover`.
- `record_expense` and `record_owner_transaction`.
- `create_sales_return`, `claim_warranty` and `returnable_lines`.
- `save_repair_warranty_default` and `set_repair_warranty`.
- `set_commission_split`, `save_compensation_plan`, `pay_commission` and `commission_summary`.
- `staff_names`.

**Commission earning:**

- `checkout_sale`, `finalize_repair_invoice` and `collect_repair_debt` were renamed to `*_base`, and execution on them is revoked.
- New functions under the original names call the base function, then earn commission once the invoice is fully paid.
- Repair finalization also fixes the invoice's warranty days.
- `authorize_sale_correction` now refuses to edit or cancel an invoice that has a return or a warranty claim.

**Row security:**

- Compensation data is readable only with `commissions.manage`.
- Owner money is readable only with `finance.manage`.
- Expenses: the person who recorded them, or the administrator.
- Handovers: the technician or a receiver.
- Return and warranty records follow invoice visibility.
- Returned-unit costs need `finance.read_costs`.

**Rollback:** drop the new objects and rename the `*_base` functions back.

**SQL acceptance test:** the [SQL acceptance test](../../supabase/tests/phase_7_returns_custody_commissions.sql) passed on development (it rolls back). It covers:

- **Handover:** 800 held, 600 declared, 500 received. The drawer rises by 500, custody falls to 300, and total funds and revenue are unchanged. Over-custody, second-pending and over-declared handovers are refused, and a retry is idempotent.
- **Returns:** 2 of 5 units refund 180 after the discount. A return of 4 more is refused. The last 3 come back damaged and refund the remaining 270 by InstaPay, with the drawer untouched. Damaged units cannot be sold, and the invoice can no longer be cancelled.
- **Return window:** after 14 days the cashier is refused and the administrator is allowed (the return is marked late).
- **Warranty:**
  - A unit in stock is swapped: no sale, no money, and the faulty unit goes to damaged stock.
  - A claim on an expired warranty is refused, and so is one on an item with no warranty.
  - With no stock left, the item is refunded.
- **Commission:**
  - A cashier sale earns 2%, and the earning survives a later cancellation.
  - A 70/30 split earns 58.50 in two rows, only after full payment, and only once.
  - A solo job with a discount earns 36.
- **Repair warranty:** a job set to 30 days prints 30, and a job using the default prints 90.
- **Commission payments:** limited to what is owed.
- **Reconciliation:** the ledger matches every new document.

### Screens

**Technicians:**

- «مهامي»: «سلّم فلوس», shown when the technician holds cash. While the cashier has not confirmed, it shows the pending handover with a cancel button.

**Cashier:**

- «استلام فلوس من فني» (`/workspace/money/handovers`): confirm the amount received, or mark that nothing was handed over.
- Cashier screen and home: a banner while a handover is waiting, and buttons for «استلام فلوس من فني» and «مصروف».
- «مصروف جديد» (`/workspace/money/expense`): amount and what it was for. The method, date and responsible employee are under «تفاصيل أكثر».
- Sales invoice page: «مرتجع» tab (quantity and condition per line, serials for serialized items, refund method) and «ضمان» tab (only lines still under warranty; swap, or refund when there is no stock). The invoice shows its returns and warranty claims, and editing or cancelling is hidden once it has any.

**Administrator:**

- «الخزنة» → «فلوس صاحب المحل»: deposits and withdrawals.
- «الموظفين» → «العمولة»: each employee's pay plan (salary, commission or both, with the percent), earned, paid and owed, and paying out.
- Repair job «الفلوس» tab:
  - The job's warranty days, editable until the invoice is issued.
  - «تقسيم عمولة الفنيين», only for anyone with `commissions.manage`.
- «إعدادات الصيانة»: default repair warranty days.

**Printed and shown:**

- Repair warranty days on the repair invoice page and the thermal receipt.
- New fund movement names on «الخزنة».

### Checks

- **Passed:**
  - Type checking, lint and Prettier on the changed files.
  - 78 unit tests, 11 of them new, for the return, split, plan, days and date parsing.
  - The production build.
  - 32 browser tests in Edge, 6 of them new signed-out checks.
  - The SQL acceptance test.
- **Supabase security advisor:** no Phase 7 findings.
- **375 px check:** a signed-in development cashier saw the home page, the cashier screen, «مصروف جديد», «استلام فلوس من فني» and an invoice page, none scrolling sideways.
- **Not done:**
  - The «مرتجع» and «ضمان» tabs could not be seen live, because development has no paid sales invoice.
  - No technician or administrator sign-in.

### Assumptions to confirm

- **Permissions:**
  - Existing permission codes are reused: `finance.start_handover`, `finance.receive_custody`, `finance.record_expense`, `sales.returns` and `commissions.manage`.
  - Owner money uses `finance.manage`.
  - A cashier can return or claim warranty only on invoices they can read (their own).
- **Commission:**
  - The technician's base is labor plus inspection, less their proportional share of the invoice discount.
  - Commission is not recalculated after a return, cancellation or plan change. It is earned at the rate in force when the invoice became fully paid.
- **Drawer and expenses:**
  - Drawer money (refunds, expenses, handovers, commission payments) needs an open shift, except for the administrator.
  - Expenses are not blocked by the drawer balance and cannot be cancelled.
- **Handovers:** one pending handover per technician. The amount received cannot exceed the amount declared.
- **Refunds:** a refund defaults to the invoice's main payment method. Another method is allowed and flagged.
- **Warranty:** a replacement swaps the same item only.

## Reference documents

[Business Rules](../BUSINESS_RULES.md) · [Financial Rules](../FINANCIAL_RULES.md) · [Maintenance Workflow](../MAINTENANCE_WORKFLOW.md)
