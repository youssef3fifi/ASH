# Phase 6 — Customer and maintenance management

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 14, 16–22, 24, 27–31.

## Business review

Follow a repair whose price rises after the first customer conversation. Identify who obtains approval, where staff record it, and how the cashier sees the revised charges and deposit. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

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

## Reference documents

[Maintenance Workflow](../MAINTENANCE_WORKFLOW.md) · [Inventory Rules](../INVENTORY_RULES.md) · [Financial Rules](../FINANCIAL_RULES.md)
