# Decision record

| Decision | Reason | Revisit when |
|---|---|---|
| One Next.js modular monolith with Supabase PostgreSQL | Counter sales, purchases and repairs share transactional stock and financial records. | A measured constraint requires an architecture change. |
| App Router, SSR employee sessions, typed SDK reads and SQL commands | Keep employee context on reads and make multi-record operations atomic. | Foundation compatibility checks reveal a concrete issue. |
| Allocate FIFO or serial cost when issuing repair parts, recognize consumed cost at finalization | The technician physically holds specific units and the invoice can be finalized after another delivery. | A proposed change alters stock availability or historical profit. |
| Derive receivables, custody and company balances from movements | Deposits, debt collections and internal transfers occur at different times from revenue recognition. | A reconciliation shows a missing event or reference. |
| Record technician cash advances on the repair request and apply them automatically when the cashier finalizes its invoice | ASH confirmed on 2 December 2026 that the technician records the advance, the cashier confirms each physical handover, and the remainder stays in custody. The branch gives no acknowledgment at collection, pending fiscal determination. | The fiscal review establishes an acknowledgment requirement, or the workflow for applying a recorded advance changes. |
| One documentation file per development phase | Each phase has its own dependencies, deliverables and acceptance evidence. | Approved changes alter scope or dependencies. |
| Deploy Next.js on Vercel | ASH selected Vercel on 2 December 2026. The supplied Supabase project is reserved for production. | ASH approves a hosting change. |
| Use hosted Supabase project `otjiidenyfwehxpeaycr` for development | ASH designated the project on 6 December 2026. The Phase 1 build and connectivity checks passed with its publishable configuration. | ASH designates a different development project. |
| Cashier starts at «فتح وردية» when no shift is open and technician starts at «طلبات الصيانة» | ASH confirmed on 2 December 2026 that cashiers count the shared drawer and enter the opening balance, and technicians see assigned repair requests on their phone. | ASH approves a change to either workflow. |
| Store every price and quantity per base unit; alternate units convert by a fixed factor | ASH confirmed on 7 December 2026 that a roll sells by the metre or whole at the same rate per metre. | ASH wants a whole-roll price that differs from the metre rate. |
| Count differences use the stock at the moment each item is counted and apply to current stock on administrator approval | Sales continue during counts (master specification section 9). ASH confirmed the workflow on 7 December 2026. | A count needs a frozen-stock period. |
| `inventory.adjust` is a separate permission from `inventory.manage` | ASH confirmed on 7 December 2026 that the administrator and chosen cashiers adjust stock, while catalog changes and write-offs stay with the administrator. | ASH changes who may adjust or write off stock. |
| Cashier handovers grant no access to another cashier’s invoices | ASH confirmed on 6 December 2026 that the covering cashier uses their own account and shift and refers another cashier’s invoice to the administrator. | ASH approves a change to the handover workflow. |
| Supplier invoices are paid all or nothing | ASH confirmed on 8 December 2026 that it never pays part of one invoice. Supplier credit may cover part of the total. | ASH starts paying invoices in instalments. |
| A credit purchase needs a supplier with at least a name and phone | ASH confirmed on 8 December 2026. Cash purchases may carry only a label. | ASH changes the minimum creditor identity. |
| Only the administrator records purchases and pays suppliers (`purchasing.manage`) | ASH confirmed on 8 December 2026. | ASH wants a cashier to receive goods. |
| The cash source is chosen at each supplier payment (shop drawer or owner) | ASH confirmed on 8 December 2026. Owner money is posted as an owner deposit and a payment. | ASH fixes one source. |
| Purchase returns are valued at the supplier's price after discounts; stock leaves at lot cost | The supplier refunds or credits what it charged; freight paid to stock is not refunded. | ASH reports suppliers refunding freight. |
| Financial corrections only on unpaid invoices with no returns and untouched stock; otherwise use a return | Keeps sold-stock costs and supplier balances consistent with history. | ASH needs to correct cost after a sale. |

Hosting plan details, fiscal workflow, hardware and unapproved business policies remain in [open questions](OPEN_QUESTIONS.md).
