# Decision record

| Decision | Reason | Revisit when |
|---|---|---|
| One Next.js modular monolith with Supabase PostgreSQL | Counter sales, purchases and repairs share transactional stock and financial records. | A measured constraint requires an architecture change. |
| App Router, SSR employee sessions, typed SDK reads and SQL commands | Keep employee context on reads and make multi-record operations atomic. | Foundation compatibility checks reveal a concrete issue. |
| Allocate FIFO or serial cost when issuing repair parts, recognize consumed cost at finalization | The technician physically holds specific units and the invoice can be finalized after another delivery. | A proposed change alters stock availability or historical profit. |
| Derive receivables, custody and company balances from movements | Deposits, debt collections and internal transfers occur at different times from revenue recognition. | A reconciliation shows a missing event or reference. |
| One documentation file per development phase | Each phase has its own dependencies, deliverables and acceptance evidence. | Approved changes alter scope or dependencies. |

The hosting provider, subscription, fiscal workflow, hardware and unapproved business policies remain in [open questions](OPEN_QUESTIONS.md).
