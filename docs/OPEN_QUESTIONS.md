# Open decisions

| First affected work | Decision ASH must supply | Evidence to record |
|---|---|---|
| Fiscal receipts and returns | Applicable Egyptian invoicing obligations, whether a technician must give the customer an acknowledgment at advance collection, current external fiscal system, mandatory receipt fields and refund restrictions | Accountant’s determination and an accepted receipt example. See [Egyptian Tax Authority guidance](https://eta.gov.eg/sites/default/files/2024-02/ERECEIPT-FAQ-V24-31-1-2024.pdf) and [Consumer Protection Agency](https://cpa.gov.eg/ar-EG/اسئلة-متكررة). |
| Barcode and receipt printing | Actual receipt and label printer models, OS, browser, paper sizes and whether printing must bypass the dialog. Phase 3 ships label layouts for 38×25, 40×30, 50×25, 50×30 and 58×40 mm plus a custom size, printed through the browser dialog. | Branch hardware inventory and tested integration path. [Browser print behavior](https://developer.mozilla.org/en-US/docs/Web/API/Window/print) |
| Shop drawer before shifts | Phase 4 records supplier payments from the drawer before Phase 5 adds shifts, so the drawer balance can go below zero | Phase 5 opening count reconciles the drawer |
| Freight from a third party | Phase 4 assumes transport and shipping are charged on the supplier's invoice. A separate carrier bill is not supported. | ASH example of a carrier-billed delivery |
| Orphaned attachment files | If saving an attachment record fails after upload, the file stays in private storage unlinked | Periodic cleanup job or accepted risk |
| Historical corrections | Treatment of supplier cost changes after a sale, and invoice corrections after collection, return, commission earning or custody settlement | Worked examples and authorized reversal or adjustment workflow |
| Minimum prices | Who can authorize a below-minimum price and how approval is captured | Permission and sample audit event |
| Warranty and return acceptance | Eligibility by condition, installed-part review, and legally permissible refund or replacement choices | Approved branch policy |
| Commissions | Individual percentages, calculation bases, multi-technician allocations and settlement workflow | Approved examples for a sale and a repair |
| Deployment and recovery | Hosting budget, maximum downtime and data loss, backup retention, monitoring, production region and plan | Approved targets and a measured restore rehearsal |

Record each answer, its owner, date and affected requirements in the [decision record](DECISIONS.md). Unanswered items remain open for the named work.
