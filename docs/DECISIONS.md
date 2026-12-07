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
| Cashier handovers grant no access to another cashier’s invoices | ASH confirmed on 6 December 2026 that the covering cashier uses their own account and shift and refers another cashier’s invoice to the administrator. | ASH approves a change to the handover workflow. |

Hosting plan details, fiscal workflow, hardware and unapproved business policies remain in [open questions](OPEN_QUESTIONS.md).
