# Phase 4 — Purchasing and suppliers

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 8–13, 24, 28–31.

## Business review

Follow a partially delivered order through receipt and settlement. Use an unpaid purchase from an occasional supplier to establish how staff will identify the creditor later. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

ASH answered on 8 December 2026:

| Question | ASH answer | How the system applies it |
|---|---|---|
| Partial payment of one supplier invoice | Never. Each invoice is paid in full or stays unpaid. | A payment must equal the invoice total (cash plus supplier credit). Anything else is rejected. |
| Minimum identity for a credit purchase from an unregistered supplier | Name and phone number | The invoice form creates a quick supplier from the name and phone. A cash purchase may carry only a label. |
| Who records deliveries and pays suppliers | The administrator only | New permission `purchasing.manage`, granted to the administrator. |
| Where cash for a supplier comes from | Chosen at each payment | Each cash payment names the shop drawer or the owner's pocket. Owner money is recorded as an owner deposit followed by the payment. |
| Existing supplier debts or credits | None. ASH starts clean. | The opening balance form exists on the supplier page but is not needed today. |

**Exception.** A supplier delivers part of an order. The administrator confirms an invoice for what arrived; the order stays open with the remaining quantities until a second invoice or a manual close.

**Acceptance example.** Order: 10 units at EGP 50 and 2 rolls at EGP 900. First delivery: 4 units and 1 roll, line discount 100, invoice discount 40, transport 60 added to stock cost, paid in cash: total EGP 1,020, unit cost EGP 51 and roll cost EGP 816 (54.40 per metre). Second delivery: the rest on credit with EGP 30 shipping as an expense: EGP 1,230 owed. After returning goods worth EGP 100 for credit, the second invoice is paid with that credit plus EGP 1,130 by bank transfer.

## Entry criteria

Inventory and authorization checks pass. Agree the minimum traceable identity for an unpaid purchase.

## Deliverables

- Supplier management.
- Purchase orders.
- Purchase invoices.
- Goods receiving.
- Supplier payments.
- Supplier balances.
- Purchase returns.
- Attachments.

Receive each delivery on its own confirmed invoice. Post receipts, supplier payable or payment, and directly related financial movements together. Cover purchase discounts, freight treatment, returns, supplier credits, warranty claims and private attachments.

## Acceptance checks

- Receive one order in two deliveries and reconcile both invoices to actual stock.
- Reject an unpaid purchase without a creditor and a partial invoice payment. Repeat a paid receipt and confirm only one stock and funds movement.
- Verify a correction cannot invalidate quantities already allocated. Compare purchase cost history without changing sale prices.

## Phase handoff

Reconcile supplier statements and inventory to purchase documents. Record the policy for historical cost corrections.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

### Implemented on 8 December 2026

Work is on branch `phase-4-purchasing-and-suppliers`.

**Database.** The [purchasing migration](../../supabase/migrations/20261208135801_phase_4_purchasing.sql) adds suppliers, purchase orders and their lines, purchase invoices with lines, invoice revisions, supplier payments, a funds ledger, a supplier ledger, purchase returns with lines, attachments and a private `purchase-attachments` storage bucket (images and PDF, 10 MB). It is applied on development project `otjiidenyfwehxpeaycr`.

**How a purchase posts.** `confirm_purchase` creates the invoice, receives every line into a new FIFO lot, updates the order's received quantities and, when paid, records the payment and the cash movement, all in one transaction under an idempotency key. Invoice discount and inventory freight are spread over the lines by value, so the lot cost is the landed cost per base unit. Shipping marked as an expense is owed to the supplier but not added to stock cost. Sale prices never change.

**Payments and balances.** Payment is all or nothing. Supplier credit (from returns or an opening credit) can cover part of the total, with the rest in cash, bank transfer, InstaPay or wallet. Balances and statements are derived from the supplier ledger.

**Returns and claims.** A return takes the named lots (or serials) out at their cost; its value is what the supplier charged after discounts. Settlement is a cash refund (paid invoices only), supplier credit, a replacement received into stock, or a warranty claim. A claim is later resolved as replaced, refunded, credited or rejected; a rejected claim puts the goods back as damaged stock on their original lots.

**Historical cost correction policy.** Header fields (supplier reference, date, notes) can always be corrected. Quantities, prices, discounts and freight can be corrected only while the invoice is unpaid, has no returns and none of its stock has left. Otherwise the administrator uses a return. Every correction keeps a before-and-after revision.

**Permissions.** New `purchasing.manage` (administrator) covers all purchasing screens and commands. The funds ledger is readable with `finance.manage`. Cashiers are refused in the database, not only in the screens.

**Screens** (Arabic, under «المشتريات والموردين»): purchasing hub with invoices, amount owed, open orders and open claims; suppliers with statements by date range and running balances; purchase orders; new purchase invoice (from an order or direct, with new items created inline); invoice page with payment, returns, claim resolution, corrections and attachments; supplier price comparison per base unit.

| Verification | Result |
|---|---|
| Application checks | Type checking, lint, formatting, 39 unit tests and the production build passed. |
| Database acceptance | The [rollback-only SQL test](../../supabase/tests/phase_4_purchasing.sql) passed on a local PostgreSQL 16 with the Phase 2 and 3 tests. It covers the two-delivery order above, rejection of an unpaid purchase without a creditor and of a partial payment, a repeated paid receipt posting once, corrections refused after stock moved, a credit return used on a later payment, a rejected and then replaced warranty claim, opening balances, and supplier and funds ledgers reconciling with invoices and payments. A smoke version passed on development and left no data. |
| Live screens | Not yet clicked through in a browser against development. |

**Open items.** See [open questions](../OPEN_QUESTIONS.md): the drawer can go below zero until Phase 5 shifts exist; freight is assumed to be charged by the supplier on the same invoice; a failed attachment record can leave an unlinked file in storage.


### Hands-on check on 9 December 2026

Signed in to development as the administrator: created order PO-00003 for 4 rolls, received 1 roll paid from the owner's pocket (PUR-00006) and 3 rolls on credit (PUR-00007), returned 1 roll for supplier credit (PR-00002), and paid PUR-00007 with 2,800 of credit and 5,600 cash. Stock (495 m), supplier credit and fund movements matched. No bug found. Notes: cancelling an order has no confirmation step, the attachment picker shows the browser's English «Choose File», and a supplier payment from the drawer is allowed even when the drawer has less cash.

## Reference documents

[Inventory Rules](../INVENTORY_RULES.md) · [Financial Rules](../FINANCIAL_RULES.md) · [Open Questions](../OPEN_QUESTIONS.md)
