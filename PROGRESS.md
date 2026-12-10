# ASH project handoff

**Checkpoint · 10 December 2026 (Cairo).** Active phase: 8 (uncommitted, see below). Earlier: **8 December 2026.** Phases 1 to 3 are merged. Phase 4 (purchasing and suppliers) is implemented on branch `phase-4-purchasing-and-suppliers`, applied on development and its database acceptance test passed. The Phase 3 and Phase 4 screens have not yet been clicked through live.

**Simpler screens · 8 December 2026.** On branch `ux-simplification` (from the Phase 4 commit), uncommitted: a menu bar on every signed-in page, section tabs, a new home screen, item and supplier pages split into tabs, and shorter forms with «تفاصيل أكثر». No business rule, permission or database change. Type checking, lint, 39 unit tests and the production build passed, and ASH's signed-in screens were checked on desktop and phone width. Every future screen follows the [simple screens guideline](docs/UX_GUIDELINES.md).

**Phase 5 · 8 December 2026.** On branch `phase-5-financial-foundation-and-pos` (from `main` 16e87f6), uncommitted for ASH: shifts, the cashier screen, sales invoices, receipts and the funds pages. The [Phase 5 migration](supabase/migrations/20261208153724_phase_5_financial_foundation_and_pos.sql) is applied on development only. Type checking, lint, 49 unit tests, the production build, the new browser tests (in Edge) and the [SQL acceptance test](supabase/tests/phase_5_pos.sql) passed. A last-unit race on development sold the unit once, but the two sales ran one after the other, not at the same moment. Not yet done: a signed-in click-through and a real thermal print. See the [Phase 5 handoff](docs/phases/05-financial-foundation-and-pos.md#implemented-on-8-december-2026).

**Hands-on check · 9 December 2026.** On branch `phase-5-hands-on-fixes` (from `main` 9393f8a, committed locally, not pushed): Phases 3, 4 and 5 were clicked through on development as a cashier and as the administrator. Three bugs are fixed: blank receipt printing, the cashier screen scrolling sideways after a sale, and the count table not refreshing after saving a line. The four older browser tests are updated. Type checking, lint, 52 unit tests and 11 browser tests (Edge) passed. Four questions for ASH are in [open questions](docs/OPEN_QUESTIONS.md). Details are in each phase guide under «Hands-on check on 9 December 2026». No thermal printer test yet.

**Phase 6 · 9 December 2026.** On branch `phase-6-customer-and-maintenance` (from `phase-5-hands-on-fixes`), uncommitted for ASH: customers, complaints, product requests, workshop jobs and home visits, assignments, parts custody, repair invoices with deposits and debt, «مهامي» for technicians, and the home numbers. The [Phase 6 migration](supabase/migrations/20261209173653_phase_6_customer_and_maintenance.sql) and the [staff names migration](supabase/migrations/20261209174248_phase_6_repair_staff.sql) are applied on development only. Type checking, lint, 67 unit tests, the production build, 26 browser tests (Edge), the [SQL acceptance test](supabase/tests/phase_6_maintenance.sql) and a signed-in cashier run at 375 px passed. Not yet done: a signed-in run as a technician on a phone and as the administrator. See the [Phase 6 handoff](docs/phases/06-customer-and-maintenance.md#implemented-on-9-december-2026).

**Phase 7 · 10 December 2026.** On branch `phase-7-returns-custody-and-commissions` (from `origin/main` 35a4a73), uncommitted for ASH. It adds:

- technician cash handovers confirmed by the cashier;
- expenses and owner money;
- sales returns and warranty replacements;
- pay plans, commission earning (cashier sales, repair labor and inspection), splits and payouts;
- repair warranty days.

The [Phase 7 migration](supabase/migrations/20261209222413_phase_7_returns_custody_and_commissions.sql) is applied on development only. These passed: type checking, lint, 78 unit tests, the production build, 32 browser tests (Edge), the [SQL acceptance test](supabase/tests/phase_7_returns_custody_commissions.sql) and a signed-in cashier check at 375 px. Not yet done: a live return or warranty claim (development has no paid sale), and signed-in runs as a technician and as the administrator. See the [Phase 7 handoff](docs/phases/07-returns-custody-and-commissions.md#implemented-on-10-december-2026).

**Phase 8 · 10 December 2026.** On branch `phase-8-reports-and-notifications` (from `main` 9705597), uncommitted for ASH. It adds:

- the administrator dashboard on the home screen (today, yesterday, week, month or two dates; every card opens its records);
- «التقارير» with 21 reports, each with Excel (.xlsx with number cells) and an A4 print page for «Save as PDF»;
- in-app notifications with a bell and unread count, created by database triggers;
- a cost-alert percent setting (default 5%).

The [Phase 8 migration](supabase/migrations/20261210090000_phase_8_reports_and_notifications.sql) is applied on development only. These passed: the [SQL acceptance test](supabase/tests/phase_8_reports_notifications.sql), type checking, lint, 106 unit tests, the production build and 39 browser tests (Edge; the new 375 px test needed a longer wait for the dev server). Not yet done: a signed-in run as the administrator, opening an exported file in Excel and saving a print as PDF. See the [Phase 8 handoff](docs/phases/08-reports-and-notifications.md#implemented-on-10-december-2026).

## What the next agent inherits

| Work | Last verified state |
|---|---|
| Requirements and planning | The [master specification](docs/MASTER_SPECIFICATION.md) matches the supplied original. All 21 required documents and all ten [phase guides](docs/ROADMAP.md) are present. Their acceptance checks describe future work. |
| Architecture | The [decision record](docs/DECISIONS.md) captures the Next.js modular monolith, Supabase access strategy, and how stock and money movements are posted. The [conceptual ERD](docs/ERD.md) and [command contracts](docs/API_CONTRACTS.md) were reviewed against the Phase 0 scenarios. |
| Implementation | [Phase 2](docs/phases/02-authentication-and-authorization.md) adds Arabic employee login, recovery and account administration, protected routes, and database permissions and audit history. [Phase 3](docs/phases/03-product-and-inventory.md) adds the item catalog, price lists, barcodes, FIFO stock lots, the movement ledger, opening stock and Excel import, adjustments, damaged stock, counts and label printing. [Phase 4](docs/phases/04-purchasing-and-suppliers.md) adds suppliers, purchase orders and invoices, all-or-nothing supplier payments, statements, returns, warranty claims, corrections and attachments. Phase 5 (shifts, POS, sales invoices, receipts, funds) is implemented and uncommitted. Phases 6–9 are unstarted. A visual refresh (7 December, branch `claude/project-thread-2yeh0c`) adds the Cairo font, lucide icons, a branded header with the signed-in employee and sign-out, a split login layout, colored status messages, role and status badges, and permissions grouped by module. It changes no server actions or form fields. |
| Supabase | ASH confirmed `otjiidenyfwehxpeaycr` for development and `tmcnjamaijrlolmokirq` for production. The Phase 2 employee access and deferred provisioning migrations are applied on development. The server-only development key is in the ignored local env file. Both disposable Auth accounts and their application records were removed after the live test. |
| Verification | Type checking, lint, formatting, the Webpack production build, 16 unit tests, four Chrome tests and hosted SQL policy tests passed. Live Chrome and signed-in Data API checks passed for provisioning, login, same-session revocation and deactivation. A hosted recovery token allowed a password change and sign-in with the new password. Recovery email delivery remains unverified. |

## Resume here

1. Phase 8: ASH reviews and commits `phase-8-reports-and-notifications`. Then, on development, as the administrator:
   - check the home dashboard for today and this month, and open a few cards;
   - open «التقارير», download one Excel file and print one report to PDF, and compare their totals with the screen;
   - give a cashier one report under «الموظفين» and check they see it without cost or profit;
   - buy an item at a higher cost and sell stock below its minimum, then check the bell.

   ASH then answers the Phase 8 assumptions in [open questions](docs/OPEN_QUESTIONS.md#phase-8-assumptions). Next eligible phase: 9.
1. Phase 7: ASH reviews and commits `phase-7-returns-custody-and-commissions`. Then, on development:
   - As the administrator: set each employee's plan under «الموظفين» → «العمولة» and the repair warranty default.
   - As a cashier: sell an item, return part of it, and claim warranty on it.
   - As a technician: collect a cash deposit and hand it over from «مهامي». The cashier confirms it.

   ASH then answers the Phase 7 assumptions in [open questions](docs/OPEN_QUESTIONS.md). Next eligible phase: 8.
1. Phase 6: ASH reviews and commits `phase-6-customer-and-maintenance`, then signs in on development as a technician on a phone (open «مهامي», record usage and a deposit) and as the administrator (set inspection fees, settle a missing part, refund a deposit). ASH answers the Phase 6 assumptions in [open questions](docs/OPEN_QUESTIONS.md). Next eligible phase: 7.
1. ASH reviews and pushes `phase-5-hands-on-fixes`, answers the four point-of-sale questions, and prints one receipt on the shop's thermal printer. Then start the Phase 6 business review.
1. Phase 5: ASH reviews and commits the branch. Then, on development, sign in as the administrator to set the approval code and receipt settings. Sign in as a cashier to open a shift, sell with a split payment, sell below the minimum with the code, print and reprint, edit and cancel, and close. Check the screens at phone width. Four older browser tests need their login and preview wording updated after the screen simplification. Next eligible phase: 6.
1. Phase 4: sign in to development as the administrator, create a purchase order, receive it in two invoices (one paid, one on credit), return an item for credit and pay the second invoice, then let ASH review the screens. Record the result in the [Phase 4 handoff](docs/phases/04-purchasing-and-suppliers.md#implemented-on-8-december-2026). Next eligible phase: 5 (financial foundation and point of sale).
1. Phase 3: sign in to development as the administrator, add an item with a roll unit, record opening stock, run a partial count and print a label, then let ASH review the screens. Record the result in the [Phase 3 handoff](docs/phases/03-product-and-inventory.md#implemented-on-7-december-2026). The label printer model is still open.
1. Phase 2 review fixes (7 December) are merged into `main`, applied on development and verified live (see the [Phase 2 handoff](docs/phases/02-authentication-and-authorization.md#review-fixes-on-7-december-2026)). Password resets without email were added the same day (administrator-set temporary passwords and administrator recovery codes). Email recovery was then removed at ASH's request. ASH now wants all work done in the local checkout `E:\ASH`; ASH commits and pushes.
2. ASH requested a way to sign in without recovery email after Supabase rate-limited sending. The [development administrator password command](README.md#employee-access) uses Supabase Auth Admin and masked local input. Its live account lookup and mismatched-password guard passed. On request, the separate development cashier was given shorter login credentials (`cashier@example.com`) and its sign-in was verified again. ASH kept it as a test account on 7 December with a new password. Four banned `phase2-live-*` technicians from the live check remain on development.
3. Consult the updated [open questions](docs/OPEN_QUESTIONS.md) at the affected phases. Fiscal receipt requirements, branch printers, historical corrections and recovery targets still need ASH input. Record confirmed answers in the [decision record](docs/DECISIONS.md).

## Keep this handoff current

Before handing work to another agent, update the date, active phase and exact stopping point above. Link the changed files, record checks actually run and their results, and name any pending decision or failed check. Replace the resume steps with the first unfinished action and its prerequisites. Keep the detailed phase scope in the roadmap so this page stays short.
