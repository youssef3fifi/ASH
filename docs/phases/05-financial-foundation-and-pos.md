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

### Implemented on 8 December 2026

Work is on branch `phase-5-financial-foundation-and-pos`, uncommitted for ASH to review.

**Business answers (ASH, 8 December 2026).** Recorded in the [decision record](../DECISIONS.md): who approves a below-minimum price, cashiers-only selling, browser printing at 58 or 80 mm, plain shop receipts, the five payment methods, the retail price list first, and how the drawer is counted.

**Database.** The [Phase 5 migration](../../supabase/migrations/20261208153724_phase_5_financial_foundation_and_pos.sql) is applied on development project `otjiidenyfwehxpeaycr`. It adds:

- shop settings (name, phone, address, receipt width and footer);
- customers (name and phone);
- cashier shifts and drawer-count discrepancies;
- sales invoices with lines, cost per FIFO lot, payments, revisions and below-minimum price exceptions;
- a hashed administrator approval code, single-use approvals and a lockout after failed codes;
- one gapless company invoice counter;
- the `sales.below_minimum` permission.

`fund_movements` gains sale, sale reversal and drawer-count adjustment kinds and a shift reference.

**How a sale posts.** `checkout_sale` runs in one transaction under the browser's idempotency key. It:

- locks the items in a fixed order;
- prices each line from the chosen list, or from the typed price;
- spreads the invoice discount over the lines by value;
- refuses any line below its minimum unless the cashier holds `sales.below_minimum` or brings a fresh administrator approval;
- takes stock FIFO and stores the cost per lot;
- requires full payment (card, InstaPay, wallet and transfer may not exceed the total, and change comes from cash only);
- posts each payment to its account (card goes to the bank).

A retry with the same key returns the same invoice. A different cart with the same key is refused.

**Shifts.** Only cashiers open shifts and sell; the administrator does not. Opening counts the shared drawer. A count that differs from the drawer balance is saved as a discrepancy for the administrator, and no money is added. Closing is one tap, with an optional count. Several cashiers may have shifts open at once.

**Corrections.**

- A cashier may edit or cancel only their own invoices, and only during their current open shift. Cancelling needs a reason.
- `sales.correct_history` (the administrator) can correct or cancel any invoice.
- An edit reverses the old stock and money and posts the new cart as a new revision. The old revision's lines and payments stay readable. The number and original time never change.

**Screens** (Arabic):

- «البيع»: open-shift form, then the cashier screen. Items appear as cards to tap: up to 300 active items, in-stock first, with category chips, and sold-out items greyed. Search filters the cards as you type and asks the database for barcodes and other items after a 250 ms pause. Enter adds a scanned barcode or code, the card picked with the arrow keys, or the only match. F2 search, F9 pay. On a phone a bottom bar keeps the total and «الدفع» in view, price-list chips with retail first, units, quantities, typed prices, line and invoice discounts, service lines, a cash customer or a picked or quick-added customer, split payment with change, the administrator code prompt when needed, and notes under «ملاحظات». After saving, it shows the invoice number and change, prints in the background and offers a reprint.
- «الفواتير»: own or all invoices, depending on permission.
- Invoice page: reprint, edit, cancel with reason, and revision history.
- «ورديتي»: totals by payment method and close.
- `/receipt/[id]`: the receipt at 58 or 80 mm.
- «الخزنة» (administrator): balances per account, recent movements, review of drawer-count differences (settle or dismiss with a note), the below-minimum audit list, and settings for the receipt and the approval code.
- Home: «فتح وردية» when no shift is open, plus «بيع جديد», «فواتيري» and «الخزنة» tiles.

| Verification | Result |
|---|---|
| Application checks | Type checking, lint and the production build passed. 49 unit tests passed, including the new [cart tests](../../tests/unit/sales-cart.test.ts). The new [signed-out route tests](../../tests/e2e/sales.spec.ts) passed in Edge (`PLAYWRIGHT_CHANNEL=msedge`; the bundled Chromium is not installed). Four older browser tests fail because the login and preview wording changed in the earlier screen simplification; they are not related to Phase 5. |
| Database acceptance | The [rollback-only SQL test](../../supabase/tests/phase_5_pos.sql) passed on development and left no data. It covers: the administrator refused at sale and shift opening; no sale without a shift; idempotent shift opening; two open shifts leaving funds unchanged; the opening difference saved for review; split tender (card 50 + cash 250 on 230 gives 70 change); idempotent checkout retry and key misuse; sequential numbers; cashiers isolated from each other's invoices; unpaid and overpaid sales refused; below minimum blocked, then allowed by administrator code (single use) or by permission, with audit rows; the last unit selling once; edit and cancel restoring stock and money; previous-shift invoices locked for the cashier but still readable; administrator historical cancel; discrepancy review; and reconciliation of lots, invoice, line and payment totals, cost coverage and sales funds. |
| Last-unit race on development | Two cashiers' committed checkouts for one remaining unit: one sale posted and the other got «insufficient stock», twice. The test tool runs SQL calls one after another, so the two transactions did not overlap in time. Two truly simultaneous sales are protected by the item row lock but have not been observed live. The fixtures were removed and the invoice counter reset. |
| Live screens and printing | Clicked through on development on 9 December 2026 as a cashier and as the administrator (see the hands-on check below). Receipts were checked in the browser's print view at 80 and 58 mm. No receipt has been printed on a thermal printer yet. |

### Hands-on check on 9 December 2026

On branch `phase-5-hands-on-fixes`, signed in to development in Edge.

- **Cashier:** opened and closed shifts, sold with split cash and InstaPay and 500 change, edited a price, cancelled with a reason, sold below the minimum with a wrong and then the right administrator code, and could not open another cashier's invoice, receipt or edit. Screens fit a 375 px phone.
- **Administrator:** saved receipt settings and the approval code, saw the below-minimum audit row, cancelled a cashier invoice, and closed a drawer difference without settlement (a note is required).
- **Fixed:** receipts printed blank because the label print rule hid everything outside `.print-area`; the hidden print frame made the cashier screen scroll about 11,000 px sideways after each sale.
- **Found, not changed (needs ASH):** a serialized item needs a serial that is in stock, but the cashier screen does not list them, and an unknown serial reports «الكمية المتاحة مش كفاية»; the drawer is at −4,000 because a Phase 4 supplier payment was taken from an empty drawer, so each shift count shows a 4,000 difference; the compressor's wholesale price is below its minimum; receipts use Arabic digits; the `@page` size `80mm auto` is not a valid size, so browsers fall back to the printer's default paper.
- All test sales were cancelled. Receipt width is now 58 mm with a footer line, and an approval code is set (kept with the local test logins).

**Open items.** The printer model is still unknown; see [open questions](../OPEN_QUESTIONS.md). ASH does not take Visa yet; the method stays and would post to the bank account.

## Reference documents

[Financial Rules](../FINANCIAL_RULES.md) · [API Contracts](../API_CONTRACTS.md) · [Permissions](../PERMISSIONS.md)
