# Phase 8 — Reports and notifications

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 16, 24–28, 32, 34–35.

## Business review

Pick a recent day the owner wanted to reconcile. Walk from a dashboard total back to the receipts, collections and transfers that explain it, and identify who should see each figure. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

## Entry criteria

Transaction postings and financial reconciliations pass.

## Deliverables

- Admin dashboard.
- Financial reports.
- Inventory reports.
- Maintenance reports.
- Excel exports.
- Arabic PDF exports.
- In-app notifications.

Deliver the administrator dashboard, date-filtered reports, supplier statements and permission-scoped Excel and Arabic PDF exports. Link dashboard figures to source documents. Deliver role-relevant in-app read and unread notifications.

## Acceptance checks

- Trace a profit figure to posted revenue, original costs and expenses. Verify a debt collection changes funds and receivables without increasing revenue.
- Check totals across Cairo midnight, Arabic PDF shaping and Excel values.
- Restock a requested product, issue one relevant notification and confirm the request reserves zero stock. Ensure exports respect cost and profit permissions.

## Phase handoff

Reconcile exported totals with on-screen reports over the same Cairo date range and retain representative outputs.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

## Implemented on 10 December 2026

On branch `phase-8-reports-and-notifications` (from `main` 9705597), uncommitted for ASH.

### Business answers (Eslam, 10 December 2026)

- Reports and the dashboard are for the administrator. The administrator can give one report to an employee as a permission. Cost and profit figures stay hidden without `finance.read_costs` or `finance.read_profits`, on the screen and in the files.
- «PDF» is a clean A4 print page (right to left, Cairo font). People save it with the browser's «Save as PDF».
- A purchase cost increase notifies only above a percent the administrator sets. The default is 5%.
- Low stock notifies once per drop. There is no new alert until the item is restocked above its minimum and drops again.

### Database

[Phase 8 migration](../../supabase/migrations/20261210090000_phase_8_reports_and_notifications.sql), applied on development (`otjiidenyfwehxpeaycr`) only:

- 21 report permissions `reports.<report>`, all for the administrator by default. `reports.read` now means the dashboard.
- `shop_settings.cost_alert_percent` (default 5).
- `notifications` table:
  - Row security means each employee reads only their own notifications.
  - Clients cannot insert, change or delete rows.
  - The partial unique index `notifications_unread_once` keeps one unread notification per person, kind and record.
- Triggers create notifications in the same transaction as the change. They cover:
  - low stock (once per drop, using `ash_private.low_stock_flags`);
  - a requested item coming back into stock (one notification per waiting request, nothing reserved);
  - purchase cost increases above the percent;
  - count differences;
  - drawer differences;
  - custody handovers confirmed, declined or short;
  - new complaints;
  - a repair ready or a visit completed;
  - assignments given, rejected or removed;
  - a visit rescheduled;
  - parts requested and issued;
  - missing parts.
- Commands: `open_notification`, `mark_notifications_read`, `save_cost_alert_percent`, `dashboard(from, to)`, `report(key, from, to, filters)` and `report_filters()`.
  - Each one checks permissions in the database.
  - Profit and cost figures come back blank without the permission.
  - `gross_profit`, `net_profit` and `valuation` refuse without the permission.
- `ash_private.money_by_day` is the one source for revenue and profit, by Cairo day.
  - Revenue is final sales less refunds, plus repair invoices.
  - Gross profit is revenue less the FIFO cost of goods (returned good units credited back, warranty replacements added), repair parts cost, and expenses tied to a repair job.
  - Net profit is gross profit less commissions earned and other expenses.
  - Collecting a debt changes money and receivables, never revenue.

### Screens

- **Admin home** (`/workspace` with `reports.read`):
  - Range buttons: today, yesterday, this week (from Saturday), this month, or two dates.
  - Money cards: revenue, gross and net profit, expenses, the combined balance (with each account), receivables and payables.
  - Stock and maintenance cards: stock value, low stock, active and completed repairs, devices ready, home visits, technicians' cash custody, parts with technicians and open complaints.
  - A short work summary.
  - Every card opens the report or list behind it.
- **«التقارير»** (`/workspace/reports`): 21 reports in four groups. Each report page has:
  - tabs for its group, the range and its filters;
  - a table of at most five columns, showing the first 200 rows, with totals over all rows;
  - «Excel» and «طباعة / PDF» buttons.
- **Excel** (`/workspace/reports/<report>/xlsx`): a real .xlsx file, written by `writeXlsx` in [xlsx.ts](../../src/modules/inventory/xlsx.ts).
  - Figures are number cells and the sheet reads right to left.
  - It has every column plus a totals line. The totals come from the same code as the screen.
- **Print** (`/print/report/<report>`): A4, landscape when the report is wide, with the same columns and totals as the Excel file.
- **Notifications**:
  - A bell in the menu bar shows the unread count.
  - «التنبيهات» has «الجديدة» and «الكل» tabs and «علّم الكل مقروء».
  - Opening a notification marks it read and goes to its record.
  - The cost-alert percent is set on that page by `purchasing.manage` or `finance.manage` holders.
- The employee permission screen names each report permission in Arabic.
- `/preview/reports`, for development only, shows the dashboard and a table with made-up figures, to check the layout without signing in.

### Checks

| Check | Result |
|---|---|
| [SQL acceptance test](../../supabase/tests/phase_8_reports_notifications.sql) on development (rolled back) | Passed. It covers: the profit trace (revenue 520, gross 410, net 376; dashboard equals reports); a debt collection of 220 leaving revenue unchanged; sales at 23:55 and 00:05 Cairo time landing on different days; a restock sending one notification per cashier with zero reserved; low stock alerting once per drop; the 5% and 30% cost thresholds; maintenance and custody notifications; and blocked access for a cashier without permission. |
| `npm run typecheck`, `npm run lint` | Passed |
| `npm test` | 106 tests passed. New ones cover Cairo days, ranges, profit math, totals, number cells in Excel and dedupe. |
| `npm run build` | Passed |
| `PLAYWRIGHT_CHANNEL=msedge npx playwright test` | 38 of 39 passed on the first full run. The one failure was the new 375 px test: its click timed out while the dev server compiled. After raising that timeout, all 7 report tests passed. |
| Screens at 375 px | The dashboard and a report table on `/preview/reports`. The page does not scroll sideways; only the table does. |

Not yet done:

- a signed-in run as the administrator (the test logins are cashiers);
- opening a downloaded file in Excel;
- saving a print as PDF in a browser.

### Assumptions to confirm

These are listed in [open questions](../OPEN_QUESTIONS.md#phase-8-assumptions).

## Reference documents

[Financial Rules](../FINANCIAL_RULES.md) · [Permissions](../PERMISSIONS.md) · [Testing](../TESTING.md)
