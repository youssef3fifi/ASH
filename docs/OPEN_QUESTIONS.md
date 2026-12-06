# Open decisions

| First affected work | Decision ASH must supply | Evidence to record |
|---|---|---|
| Fiscal receipts and returns | Applicable Egyptian invoicing obligations, whether a technician must give the customer an acknowledgment at advance collection, current external fiscal system, mandatory receipt fields and refund restrictions | Accountant’s determination and an accepted receipt example. See [Egyptian Tax Authority guidance](https://eta.gov.eg/sites/default/files/2024-02/ERECEIPT-FAQ-V24-31-1-2024.pdf) and [Consumer Protection Agency](https://cpa.gov.eg/ar-EG/اسئلة-متكررة). |
| Barcode and receipt printing | Actual receipt and label printer models, OS, browser, paper sizes and whether printing must bypass the dialog | Branch hardware inventory and tested integration path. [Browser print behavior](https://developer.mozilla.org/en-US/docs/Web/API/Window/print) |
| Purchasing | Minimum creditor identity for unregistered suppliers and settlement of opening balances and credits against fully payable invoices | Approved example payable and supplier statement |
| Historical corrections | Treatment of supplier cost changes after a sale, and invoice corrections after collection, return, commission earning or custody settlement | Worked examples and authorized reversal or adjustment workflow |
| Minimum prices | Who can authorize a below-minimum price and how approval is captured | Permission and sample audit event |
| Warranty and return acceptance | Eligibility by condition, installed-part review, and legally permissible refund or replacement choices | Approved branch policy |
| Commissions | Individual percentages, calculation bases, multi-technician allocations and settlement workflow | Approved examples for a sale and a repair |
| Phase 1 integration checks | Development project `otjiidenyfwehxpeaycr` designated on 6 December 2026. The supplied ASH project is designated for production. | A successful live connectivity check. The build passed with the development configuration. |
| Deployment and recovery | Hosting budget, maximum downtime and data loss, backup retention, monitoring, production region and plan | Approved targets and a measured restore rehearsal |

Record each answer, its owner, date and affected requirements in the [decision record](DECISIONS.md). Unanswered items remain open for the named work.
