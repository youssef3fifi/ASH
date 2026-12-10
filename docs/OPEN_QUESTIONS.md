# Open decisions

| First affected work | Decision ASH must supply | Evidence to record |
|---|---|---|
| Point of sale (hands-on check, 9 December 2026) | Whether the cashier picks a serial from the in-stock list; whether a supplier payment may take the drawer below zero; whether a price list may be below an item's minimum; Arabic or 0–9 digits on receipts | ASH's answer, recorded in the decision record |
| Maintenance (Phase 6, 9 December 2026) | Whether the Phase 6 assumptions hold: transferred visits billed on the workshop job, implicit acceptance of assignments, damaged custody parts not moved to damaged stock, retail price for products on repair invoices, no shift needed to bill, no cancelling a repair invoice | ASH's answer, recorded in the decision record |
| Fiscal receipts and returns | Applicable Egyptian invoicing obligations, whether a technician must give the customer an acknowledgment at advance collection, current external fiscal system, mandatory receipt fields and refund restrictions | Accountant’s determination and an accepted receipt example. See [Egyptian Tax Authority guidance](https://eta.gov.eg/sites/default/files/2024-02/ERECEIPT-FAQ-V24-31-1-2024.pdf) and [Consumer Protection Agency](https://cpa.gov.eg/ar-EG/اسئلة-متكررة). |
| Barcode and receipt printing | Actual receipt and label printer models, OS, browser, paper sizes and whether printing must bypass the dialog. Phase 5 receipts print through the browser at 58 or 80 mm, chosen in settings. Phase 3 ships label layouts for 38×25, 40×30, 50×25, 50×30 and 58×40 mm plus a custom size, printed through the browser dialog. | Branch hardware inventory and tested integration path. [Browser print behavior](https://developer.mozilla.org/en-US/docs/Web/API/Window/print) |
| Shop drawer before shifts | Resolved by Phase 5: the first shift opening saves the counted difference for the administrator to settle | — |
| Card settlement account | ASH does not take Visa yet (8 December 2026). The method stays and would post to the bank account | ASH names the account when it starts taking cards |
| Freight from a third party | Phase 4 assumes transport and shipping are charged on the supplier's invoice. A separate carrier bill is not supported. | ASH example of a carrier-billed delivery |
| Orphaned attachment files | If saving an attachment record fails after upload, the file stays in private storage unlinked | Periodic cleanup job or accepted risk |
| Historical corrections | Treatment of supplier cost changes after a sale, and invoice corrections after collection, return, commission earning or custody settlement | Worked examples and authorized reversal or adjustment workflow |
| Minimum prices | Answered 8 December 2026: administrator code on the cashier screen or `sales.below_minimum` (see [decisions](DECISIONS.md)) | — |
| Warranty and return acceptance | Eligibility by condition, installed-part review, and legally permissible refund or replacement choices | Approved branch policy |
| Commissions | Answered 9 December 2026 (see [decisions](DECISIONS.md)). Individual percentages are set by the administrator in «العمولة» | — |
| Returns, custody and commissions (Phase 7, 10 December 2026) | Whether the Phase 7 assumptions hold: the technician's base is after their share of the invoice discount; commission is not recalculated after a return or plan change; drawer refunds and expenses need an open shift except for the administrator; expenses are not cancellable; a refund may use another method (flagged); an invoice with a return cannot be edited or cancelled | ASH's answer, recorded in the decision record |
| Deployment and recovery | Hosting budget, maximum downtime and data loss, backup retention, monitoring, production region and plan | Approved targets and a measured restore rehearsal |

Record each answer, its owner, date and affected requirements in the [decision record](DECISIONS.md). Unanswered items remain open for the named work.
