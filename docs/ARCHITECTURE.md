# Architecture

ASH uses one Next.js application and one Supabase PostgreSQL database. PostgreSQL owns stock, funds, access decisions and historical transaction records. One branch shares its inventory and cash drawer across concurrent shifts.

| Area | Responsibility |
|---|---|
| `src/app/` | Arabic RTL routes, layouts, Server Actions and authorized export handlers. Server Components read data. POS scanning and other interactive controls run in Client Components. |
| `src/modules/` | Catalog, inventory, purchasing, sales, customers, maintenance, custody, finance, commissions, reporting and administration. Each module owns its screens, queries and commands. |
| `src/components/` and `src/lib/` | Shared UI, request-scoped Supabase clients, Arabic message mapping, EGP formatting and Cairo business dates. |
| `supabase/` and `tests/` | Future migrations, database permission and concurrency tests, calculation tests and employee workflow tests. |

A sale enters through a validated Server Action under the employee’s session. One PostgreSQL command checks permissions and shift, locks inventory, assigns allocations and an invoice number, posts tender movements and writes the audit event. The response identifies the committed invoice. Receipt printing and reprinting use that record.

Purchasing introduces the funds movement used by paid receipts. POS extends that foundation. Maintenance reuses allocations at issue and payment posting at collection. Reporting reads posted transactions with the requesting employee’s permissions.

Use Supabase Auth with cookie-based SSR, generated database types and the SDK. Restrict privileged credentials to administrative server operations. Private Storage holds purchase invoice attachments. See [security](SECURITY.md), [command contracts](API_CONTRACTS.md) and the [conceptual ERD](ERD.md).

Technical references: [Next.js project structure](https://nextjs.org/docs/app/getting-started/project-structure), [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client), [shadcn/ui RTL](https://ui.shadcn.com/docs/rtl).
