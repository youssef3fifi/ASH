# Phase 5 — Financial foundation and POS

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 8–10, 13–16, 24, 28–31, 33–35.

## Business review

Price a basket where an invoice discount would put one item below its minimum. Walk through the cashier’s options, who can approve an exception, and what appears on the receipt. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

## Entry criteria

Purchasing movements and available stock reconcile. Obtain fiscal and printer decisions for branch acceptance.

## Deliverables

- Financial movements.
- Payment methods.
- Shared company funds.
- Cashier shifts.
- POS.
- Sales invoices.
- Payments.
- Invoice printing.
- Transaction corrections.

Implement shifts on the shared drawer, keyboard and scanner checkout, price lists and effective minimum-price checks, mixed tenders, company invoice numbering, post-commit receipt printing, revisions and authorized cancellation. Support the cash customer and named customer selection.

## Acceptance checks

- Race two cashiers for the final unit. Exactly one sale posts. Retry checkout after a lost response and receive the same invoice.
- Open two shifts and verify company funds do not increase. Test split tender and cash change.
- Disconnect the printer after commit and reprint the original invoice. Check current-shift ownership and previous-shift restrictions.

## Phase handoff

Reconcile invoice totals, recorded cost and payment locations. Verify 58 mm and 80 mm Arabic receipts on approved devices.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

## Reference documents

[Financial Rules](../FINANCIAL_RULES.md) · [API Contracts](../API_CONTRACTS.md) · [Permissions](../PERMISSIONS.md)
