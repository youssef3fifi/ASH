# ASH Management System — Master Project Specification

## 1. Your Role

Act as a senior full-stack software engineer, software architect, database architect, UI/UX designer, security engineer, and QA engineer responsible for planning and building a production-ready business management system for ASH.

You must follow the business requirements, technical constraints, and operational rules defined in this document.

Do not build a generic CRM template. Build a complete, integrated business management application specifically designed around ASH's actual business operations.

Prioritize:

- Data integrity.
- Financial accuracy.
- Inventory accuracy.
- Security.
- Maintainability.
- Performance.
- Simplicity.
- Excellent Arabic user experience.
- Production readiness.

Do not introduce unnecessary features, architectural complexity, dependencies, or infrastructure.

---

## 2. Company Overview

ASH is an Egyptian company specializing in selling air conditioning and household appliance spare parts, as well as providing repair and home maintenance services.

The company operates through a single physical branch with one shared inventory.

### Business Activities

1. Air conditioning spare parts sales.
2. Household appliance spare parts sales.
3. Air conditioning maintenance.
4. Refrigerator maintenance.
5. Washing machine maintenance.
6. Microwave maintenance.
7. Workshop repair services.
8. Home inspection and maintenance services.
9. Product barcode generation and printing.
10. Point-of-sale operations.

The application is exclusively intended for internal company employees.

There is no public-facing website, customer portal, or e-commerce store.

---

## 3. Approved Technology Stack

Use the following approved technologies:

- Programming language: TypeScript.
- Framework: Next.js Full Stack.
- Frontend: React.
- Backend: Next.js server-side functionality.
- Database provider: Supabase.
- Database engine: PostgreSQL through Supabase.
- Styling: Tailwind CSS.
- UI components: shadcn/ui.
- Architecture: Modular Monolith.
- Application type: Responsive web application.
- Connectivity: Online only.
- Version control: Git.
- Development environment: Codex.

### Recommended Technical Components

Evaluate and use the following where appropriate:

- Next.js App Router.
- Supabase Auth.
- Supabase Storage.
- Supabase JavaScript SDK.
- Supabase SSR integration.
- PostgreSQL database functions and transactions.
- Supabase SQL migrations.
- Zod for runtime validation.
- React Hook Form.
- TanStack Table.
- Vitest for unit and integration testing.
- Playwright for end-to-end testing.

These recommended components are not all individually approved yet. Explain any significant technical decision before adopting it.

Do not introduce Prisma or another ORM automatically. Evaluate whether the Supabase SDK, generated database types, and SQL functions are sufficient.

Do not use a separate backend framework unless explicitly approved.

Do not introduce microservices, Kubernetes, Redis, or additional infrastructure without a demonstrated requirement.

Verify current official documentation and compatibility before selecting dependency versions.

---

## 4. Localization and User Experience

The entire application must be designed for Egyptian Arabic-speaking employees.

### Localization Requirements

- All user-facing content must be in Arabic.
- Use clear, natural Egyptian Arabic terminology.
- Full right-to-left layout.
- Arabic navigation menus.
- Arabic form labels.
- Arabic validation messages.
- Arabic notifications.
- Arabic error messages.
- Arabic invoices.
- Arabic reports.
- Arabic printing templates.
- Egyptian Pound (EGP) as the only currency.
- Africa/Cairo as the business timezone.
- Correct handling of Egyptian local dates and times.

All source code, database identifiers, technical documentation, comments, and internal architecture should be written in English.

Do not expose technical error messages directly to employees.

### Device Support

Admin:

- Desktop-first dashboard.
- Responsive tablet and mobile support.

Cashier:

- Desktop-first POS interface.
- Optimized for fast keyboard and barcode scanner interactions.

Technician:

- Mobile-first responsive interface.
- Accessible through a standard mobile browser.
- Simple navigation and large touch-friendly controls.

The application does not need offline functionality.

---

## 5. System Architecture

Implement a modular monolith with a single Next.js application and a single Supabase PostgreSQL database.

Separate the system into clearly defined business modules.

### Core Modules

1. Authentication.
2. Users and permissions.
3. Products and categories.
4. Inventory.
5. Purchasing.
6. Suppliers.
7. Barcode management.
8. Point of sale.
9. Sales invoices.
10. Customers.
11. Customer complaints.
12. Customer product requests.
13. Workshop maintenance.
14. Home services.
15. Technician management.
16. Spare parts custody.
17. Financial custody.
18. Returns and replacements.
19. Product warranties.
20. Financial management.
21. Customer receivables.
22. Supplier payables.
23. Employee commissions.
24. Reports and analytics.
25. Notifications.
26. Audit logs.
27. System settings.

Each module must have clear responsibilities and boundaries.

Keep business logic separate from UI components.

Do not duplicate business rules across modules.

Use shared domain services for operations involving multiple modules.

Critical financial and inventory operations must execute atomically within database transactions.

---

## 6. User Roles and Permissions

The system has three default user roles.

### Admin — المدير

Only one administrator account is required.

Default responsibilities:

- Manage employees.
- Manage permissions.
- Manage products and services.
- Manage pricing.
- Manage inventory.
- Manage suppliers.
- Manage purchases.
- Monitor sales.
- Monitor maintenance.
- Assign technicians.
- Manage finances.
- Monitor profits.
- Manage commissions.
- Review reports.
- Review audit logs.
- Approve exceptional operations.
- Correct and cancel existing transactions.

The administrator does not perform normal cashier sales by default.

### Cashier — الكاشير

Multiple cashiers can work simultaneously.

Default responsibilities:

- Open and close shifts.
- Sell products and services.
- Create invoices.
- Register customers.
- Create maintenance requests.
- Book home inspections.
- Assign technicians.
- Issue spare parts.
- Collect payments.
- Collect outstanding maintenance debts.
- Receive technician financial custody.
- Process returns and replacements.
- Record expenses.
- Print invoices and barcodes.
- Perform authorized inventory adjustments.

Cashiers can access their own sales and previous invoices.

They cannot access other cashiers' sales, purchase costs, profits, or administrative reports by default.

### Technician — الفني

Default responsibilities:

- View assigned jobs.
- Accept or reject assignments.
- View customer and device information for assigned jobs.
- Record diagnostics.
- Update maintenance status.
- Determine service prices.
- Determine required spare parts.
- Request spare parts.
- Record consumed and returned parts.
- Record repair details.
- Perform home inspections.
- Collect home service payments.
- View personal operational custody.

Technicians can repair all supported appliance types.

Technicians cannot view purchase costs or company profits by default.

### Custom Permissions

The administrator can customize permissions individually for every employee.

Default roles are permission templates, not permanently fixed restrictions.

The administrator can grant any business permission to an employee, including access to:

- Purchase costs.
- Profit information.
- Reports.
- Administrative operations.
- Financial information.

Enforce permissions at the server and database levels.

Do not rely on hiding UI elements for authorization.

Prevent unauthorized privilege escalation.

Preserve the single-administrator account requirement.

When an employee leaves the company, deactivate the account instead of deleting it.

Preserve all historical employee activity.

---

## 7. Product Management

Support air conditioning and household appliance spare parts.

### Product Information

Products should support:

- Product name.
- Internal SKU.
- Category.
- Subcategory.
- Optional brand.
- Optional manufacturer.
- Unit of measurement.
- Purchase cost information.
- Selling prices.
- Minimum selling price.
- Low-stock threshold.
- Warranty period.
- Barcode information.
- Optional variants.
- Optional serial number tracking.
- Optional batch tracking.
- Optional expiration tracking.
- Active or inactive status.

Product images are not required.

Appliance compatibility databases are not required.

### Product Categories

Support hierarchical categories and subcategories.

### Product Variants

Support both independent products and optional product variants.

Examples:

- 1.5 HP compressor.
- 2.25 HP compressor.
- 3 HP compressor.
- Different cable specifications.
- Different capacitor capacities.

Each independently sellable product or variant must have its own SKU and inventory identity.

### Units of Measurement

Support:

- Piece.
- Meter.
- Kilogram.
- Gram.
- Roll.
- Box.
- Custom units.

Support automatic unit conversion.

Example:

A cable roll containing 100 meters can be purchased as one roll and sold by the meter.

Allow fractional quantities up to two decimal places for non-serialized products.

Serialized products must use whole-number quantities.

### Product Lifecycle

Discontinued products must be deactivated instead of deleted.

Preserve all historical transactions.

---

## 8. Pricing Management

Support multiple configurable price lists.

Cashiers manually select the applicable price list.

Do not permanently associate customers with price lists.

Allow cashiers to modify selling prices during checkout.

The final selling price must not fall below the configured minimum selling price through ordinary cashier operations.

Support:

- Item-level discounts.
- Invoice-level discounts.
- Manual price overrides.

There is no fixed cashier discount percentage limit as long as the minimum selling price is respected.

Any exception requiring a sale below the minimum price must be explicitly authorized and audited according to the approved permission rules.

Record:

- Original selling price.
- Modified selling price.
- Responsible employee.
- Date and time.

A mandatory reason is not required for ordinary selling price modifications.

Maintain historical selling price and purchase cost records.

Purchase cost increases must generate administrator warnings.

Do not automatically change selling prices when purchase costs increase.

---

## 9. Inventory Management

The company has one shared inventory.

Do not implement multiple warehouses or physical shelf locations.

### Inventory Requirements

Support:

- Current available quantity.
- Inventory valuation.
- Purchase batches.
- Serial number tracking.
- Optional expiration tracking.
- Inventory movement history.
- Low-stock thresholds.
- Damaged inventory.
- Opening inventory.
- Manual inventory adjustments.
- Full inventory counts.
- Partial inventory counts.
- Technician spare parts custody.

### Inventory Rules

Never allow negative inventory.

Direct POS sales deduct inventory when the sale is finalized.

Do not reserve inventory for unfinished sales, customer product requests, or quotations.

Maintenance spare parts are deducted from available inventory when physically issued to a technician.

Unused parts can return to available inventory after authorized staff confirmation.

Track issued, consumed, returned, damaged, and missing parts.

Damaged inventory must remain unavailable for sale.

Admin and authorized cashiers can perform manual inventory adjustments.

Manual adjustments require a reason and complete audit history.

### Inventory Counting

Allow full and partial inventory counts.

Allow sales to continue while counting is in progress.

Reconcile stock movements occurring during the counting process.

Inventory count discrepancies require administrator approval before adjustment.

### Opening Inventory

Support:

- Manual opening inventory entry.
- Excel import.
- Opening quantities.
- Opening purchase costs.
- Serial numbers where applicable.

Opening inventory must not be treated as a new purchase expense or automatically create supplier debt.

---

## 10. Inventory Costing and FIFO

Use FIFO — First In, First Out — for non-serialized products.

Use actual acquisition cost for individually serialized products.

Example:

- First batch: 10 units at EGP 2,000.
- Second batch: 10 units at EGP 2,400.
- Sale: 12 units.

Cost of goods sold:

- 10 × EGP 2,000.
- 2 × EGP 2,400.
- Total cost: EGP 24,800.

Store the cost of goods sold when a direct sales invoice is finalized.

Historical profits must not change automatically when future purchase costs change.

### Maintenance Costing

Maintenance spare parts are physically deducted from available inventory when issued to the technician.

Their final financial cost must be recorded when the maintenance invoice is finalized.

Maintain the relationship between issued parts and their original inventory batches or serial numbers.

Do not allocate unrelated newer inventory batches when finalizing maintenance invoices.

Define and document the exact relationship between physical issuance, FIFO allocation, consumption, and final financial cost recognition before implementation.

Do not deduct inventory twice.

---

## 11. Supplier Management

Implement simplified supplier management.

Supplier information:

- Supplier name.
- Company name.
- Phone number.
- Address.
- Notes.
- Outstanding payable balance.
- Supplier credit balance.
- Purchase history.
- Payment history.
- Return history.
- Warranty claim history.

Supplier registration is optional when creating a purchase.

However, unpaid purchases must have a traceable creditor identity.

Support opening supplier payable balances and supplier credits.

Support supplier account statements filtered by date.

Support historical product purchase price comparisons between suppliers.

Do not implement a complex supplier relationship management system.

---

## 12. Purchasing Management

Only the administrator has purchasing permissions by default.

### Purchasing Features

- Optional purchase orders.
- Purchase invoices.
- Partial purchase order deliveries.
- Independent purchase invoices for each received delivery.
- Product creation during purchase entry.
- Cash purchases.
- Credit purchases.
- Item-level discounts.
- Invoice-level discounts.
- Transportation costs.
- Shipping costs.
- Optional supplier invoice numbers.
- Internal purchase invoice numbers.
- Optional image and PDF attachments.

Purchase invoices are immediately confirmed.

Do not implement purchase invoice drafts.

### Supplier Payments

A purchase invoice is either:

- Fully paid.
- Fully unpaid.

Do not support partial payments for individual supplier purchase invoices.

Payments must be linked to a specific purchase invoice.

Do not support advance supplier payments.

Support supplier credits resulting from returns and opening balances.

Supplier debt due-date tracking is not required.

Supported payment methods:

- Cash.
- Bank transfer.
- InstaPay.
- Electronic wallets.

### Purchase Costs

Update the latest purchase cost when purchased goods are received.

Transportation and shipping costs can be:

- Allocated to inventory acquisition cost.
- Recorded as separate expenses.

The administrator selects the appropriate treatment.

### Purchase Corrections

Allow authorized administrator corrections.

Maintain complete before-and-after history.

Reject modifications that would result in negative inventory or invalidate subsequent inventory allocations.

### Purchase Returns

Support full and partial returns linked to original purchases.

Supplier settlement methods:

- Cash refund.
- Supplier credit.
- Replacement products.

Track supplier warranty claims until replaced, refunded, or rejected.

---

## 13. Barcode Management

Every product or independently sellable variant has a unique internal SKU.

Generate SKUs automatically with optional customization.

Barcodes are optional.

Support:

- One primary barcode per sellable product or variant.
- Manufacturer barcode aliases.
- Internal company barcodes.
- Alternative unit barcodes.
- Historical barcode aliases.

All active barcode values must uniquely resolve to the correct product and unit.

Prevent barcode conflicts.

Support different barcode arrangements for rolls and individual meters.

### Barcode Permissions

Admin by default:

- Generate barcodes.
- Modify barcodes.
- Deactivate barcodes.

Admin and cashier by default:

- Print barcodes.
- Reprint barcodes.

### Barcode Printing

Support:

- Individual printing.
- Bulk printing.
- Printing based on received purchase quantities.
- Adjustable label quantities.
- Custom label sizes.
- Custom label templates.
- Optional selling price.
- Product name.
- SKU.
- Barcode.

Use dedicated thermal barcode label printers.

Do not require QR codes.

### Barcode Scanner Behavior

When scanning an existing product:

- Add the product to the current invoice.
- Repeated scanning increases its quantity.

For products sold by weight or length:

- Open quantity entry.

For serialized products:

- Request the appropriate serial number.

For unknown barcodes:

- Display an Arabic error message.
- Allow manual product search.

Support scanner input and manual entry.

Services do not require barcodes.

---

## 14. Point of Sale

Build a fast, keyboard-friendly POS interface.

Support:

- Product sales.
- Service sales.
- Mixed product and service invoices.
- Product search.
- Barcode scanning.
- SKU search.
- Category filtering.
- Quantity changes.
- Price list selection.
- Manual price modifications.
- Discounts.
- Customer selection.
- Mixed payment methods.
- Cash change calculation.
- Invoice printing.
- Invoice reprinting.

### Customer Requirements

Customer information is optional for ordinary direct sales.

Use a default cash customer when no customer is selected.

Customer information is mandatory for maintenance and any transaction involving customer debt.

### Payment Methods

Support:

- Cash.
- Visa/card.
- InstaPay.
- Electronic wallets.
- Bank transfer.

Allow multiple payment methods within one invoice.

### Direct Sales Rules

Direct product sales must be fully paid.

Do not allow:

- Credit product sales.
- Partial payment of direct product sales.
- Negative inventory.
- Suspended invoices.
- Quotations.
- Inventory reservations.

### Mixed Invoices

An invoice may contain direct-sale products and maintenance services.

Direct-sale products must be fully paid.

Any outstanding balance must belong exclusively to maintenance services.

### Invoice Management

Use one company-wide sequential invoice numbering system.

Cashiers can modify or cancel their own completed invoices during their current shift, subject to permissions and business validations.

Invoice cancellation requires a reason.

Previous-shift invoices are read-only for ordinary cashiers.

The administrator can perform authorized historical corrections and cancellations.

Preserve the original invoice and all revisions.

Do not allow permanent deletion of finalized invoices.

Do not allow cashiers to backdate invoices.

Support internal notes and customer-visible notes.

### Invoice Printing

Support thermal receipt printers:

- 58 mm.
- 80 mm.

Automatically print after successful checkout.

Allow identical reprinting without requiring a duplicate watermark.

Keep customer receipts minimal, including purchased items and totals, with any legally required information.

Do not implement electronic invoice delivery through WhatsApp or email.

Printing failure must not duplicate or roll back an already completed sale.

---

## 15. Cashier Shifts

Multiple cashiers can operate simultaneously.

Each cashier must open a shift before performing sales.

Record the opening balance.

All cashiers use one shared company cash drawer.

Do not create independent physical cash drawers for each cashier.

Each cashier can close their shift independently.

Do not require cash drawer reconciliation when closing a shift.

Record:

- Shift start time.
- Shift end time.
- Responsible cashier.
- Associated transactions.
- Opening balance.

Opening a shift must not create duplicate company funds.

Cash discrepancies can be recorded separately and require administrator review before settlement.

---

## 16. Customer Management

Implement simplified customer management.

Required customer information:

- Name.
- Phone number.

Optional information:

- Address.
- Additional addresses.

Support multiple addresses per customer.

Warn when a phone number already exists.

Do not prevent registration solely because a phone number is duplicated.

Do not implement customer classifications.

Do not implement independent customer appliance ownership records.

Device information belongs to maintenance requests.

### Customer History

Provide maintenance history.

Do not require a comprehensive customer relationship history for ordinary product sales.

### Customer Complaints

Support:

- Complaint registration.
- Complaint details.
- Complaint status.
- Resolution tracking.

### Unavailable Product Requests

Allow employees to register customer requests for unavailable products.

Record the customer, requested product, quantity, and relevant details.

Notify the cashier when the requested product becomes available.

Do not create a finalized sales invoice or reserve inventory for these requests.

---

## 17. Workshop Maintenance

Support repairs for:

- Air conditioners.
- Refrigerators.
- Washing machines.
- Microwaves.
- Other supported household appliances.

### Maintenance Request Information

Record:

- Customer.
- Device type.
- Brand.
- Model.
- Serial number.
- Optional specifications.
- Reported problem.
- Assigned technician.
- Optional additional technicians.
- Diagnostic details.
- Repair details.
- Required spare parts.
- Consumed spare parts.
- Labor charges.
- Inspection charges.
- Optional expected completion date.
- Payment information.
- Maintenance history.

Only essential customer, device, and reported problem information is required during initial registration.

Do not require device photographs.

Do not print device intake receipts.

### Maintenance Statuses

Use the following statuses:

- Received — تم الاستلام
- Under Repair — قيد الصيانة
- Repaired — تم الإصلاح
- Delivered — تم التسليم
- Not Repaired — لم يتم الإصلاح
- Cancelled — ملغي

Track every status change with employee identity and timestamp.

### Maintenance Workflow

1. Cashier creates a maintenance request.
2. Technician assignment may occur immediately or later.
3. Technician receives the assigned job.
4. Technician diagnoses the problem.
5. Technician determines required parts and labor charges.
6. Technician requests spare parts.
7. Authorized employee issues spare parts.
8. Technician performs the repair.
9. Technician records consumed and unused parts.
10. Technician marks the repair as completed.
11. Cashier reviews the details.
12. Cashier finalizes the maintenance invoice.
13. Customer makes full or partial payment.
14. Device is delivered.
15. Any remaining balance is tracked as customer debt.

Initial customer approval is not mandatory before beginning repairs.

If the cost increases above a previously communicated price, obtain customer approval before proceeding with the additional cost.

### Unsuccessful Repairs

If a device cannot be repaired:

- Mark the request as Not Repaired.
- Record the reason.
- Record applicable inspection charges.

### Maintenance Warranty

There is no warranty on maintenance labor.

If the customer returns with the same problem, reopen the existing maintenance request.

Preserve previous invoices and repair history.

Record new charges separately.

Warranty coverage for installed spare parts is determined by the administrator on a case-by-case basis.

---

## 18. Home Inspection and Maintenance

Allow cashiers to book home inspection requests.

Required information:

- Customer.
- Address.
- Device type.
- Reported problem.
- Appointment date.
- Appointment time window.

Example:

10 AM to 2 PM.

### Home Service Statuses

- Booked — تم الحجز
- In Progress — قيد التنفيذ
- Completed — تم الانتهاء
- Cancelled — ملغي

Technician assignment is an operation, not a separate mandatory status.

### Home Service Workflow

1. Cashier registers the request.
2. Technician is assigned.
3. Technician visits the customer.
4. Technician performs diagnosis.
5. Technician determines inspection and repair charges.
6. Technician performs repairs when possible.
7. Technician records used spare parts and labor.
8. Payment may be collected by the technician or cashier.
9. Cashier finalizes the invoice.
10. The request is completed.

If workshop repair is necessary, transfer the request to workshop maintenance while preserving the home inspection history.

Allow cancellation and rescheduling with a recorded reason.

Do not implement technician calendar management.

Allow overlapping technician appointments without conflict warnings.

---

## 19. Technician Management

All technicians can repair all supported device types.

Support:

- One primary technician per request.
- Optional additional technicians.
- Assignment by admin or cashier.
- Assignment after request creation.
- Technician reassignment.
- Assignment history.
- Technician rejection with a mandatory reason.

Technicians can view only their assigned jobs by default.

Technicians cannot create maintenance requests by default.

Provide a simple task list.

Do not implement:

- Attendance tracking.
- Check-in/check-out.
- GPS tracking.
- Technician calendars.
- Automated scheduling.
- Route optimization.

---

## 20. Spare Parts Custody

Track spare parts physically issued to technicians.

### Custody Lifecycle

- Requested.
- Issued.
- Consumed.
- Returned.
- Damaged.
- Missing.

Technicians request parts.

Admin or cashier confirms issuance.

Deduct parts from available inventory when issued.

Return unused parts to available inventory only after authorized confirmation.

Track custody per technician and maintenance request.

Prevent consumption or return of quantities exceeding issued quantities.

For missing parts:

- Record missing quantity.
- Record the reason.
- Notify the administrator.
- Allow the administrator to determine settlement.

Do not automatically deduct missing parts from employee compensation.

Old parts removed from customer devices are returned to the customer.

Do not track removed old parts as company inventory.

---

## 21. Maintenance Payments and Receivables

Unlike direct product sales, maintenance supports:

- Optional deposits.
- Partial payments.
- Full payments.
- Outstanding balances.
- Device delivery before full payment.

A maintenance invoice is finalized when the repair is completed and the cashier approves the final charges.

The maintenance invoice payment status must remain independent of the operational maintenance status.

### Payment Statuses

Support appropriate payment states, including:

- Unpaid.
- Partially paid.
- Fully paid.

Calculate outstanding balances from recorded payment transactions.

Do not rely on manually edited balance fields.

Allow cashiers to collect outstanding maintenance debts through partial or full payments.

Every payment must be linked to the original maintenance invoice or the appropriate pre-invoice deposit record.

Deposits must be deducted from the final amount payable.

If maintenance is cancelled after a deposit, the administrator determines the refundable amount.

Record all refunds and retained charges.

Do not recognize deposits as earned service revenue before the appropriate service completion and settlement.

---

## 22. Technician Financial Custody

Technicians can collect home service payments using the same payment methods available to cashiers.

Cash collected by a technician must be recorded as financial custody until handed over.

Track:

- Technician.
- Customer.
- Related maintenance request.
- Related invoice or deposit.
- Collected amount.
- Payment method.
- Collection date.
- Amount handed over.
- Remaining custody balance.

Technicians can hand over collected cash at any time.

The cashier must confirm receipt.

Do not allow technicians to spend money directly from collected financial custody.

Record expenses separately.

Electronic payments received directly into company accounts must not be treated as physical cash held by a technician.

The transfer of money from technician custody to the shared company cash drawer is an internal transfer, not new revenue.

Prevent double counting.

---

## 23. Returns, Replacements, and Warranties

Support product returns and replacements.

Returns must be linked to the original sales invoice.

Support full and partial returns.

Use original transaction prices, discounts, quantities, and relevant cost information.

Prevent returning more than the originally purchased quantity after accounting for previous returns.

Return acceptance depends on product condition and administrator policy, subject to applicable consumer protection requirements.

Admin and cashier can process returns by default.

### Inventory Treatment

- Good condition: return to available inventory.
- Damaged condition: move to damaged inventory.

### Refund Methods

Support:

- Original payment method.
- Alternative payment method with proper recording.

### Product Warranty

Support configurable warranty periods per product.

When an eligible product fails during its warranty period:

- Replace it directly if stock is available.
- Refund the product value if replacement stock is unavailable.

Warranty replacements must not be recorded as new sales revenue.

Track serial numbers for applicable products.

Warranty coverage for spare parts installed during maintenance is determined by the administrator.

---

## 24. Financial Management

Implement simplified operational financial management.

Do not implement a complete accounting or ERP general ledger system.

### Financial Features

- Revenue tracking.
- Expense tracking.
- Gross profit.
- Net profit.
- Company funds.
- Cash balances.
- Electronic payment balances.
- Technician financial custody.
- Customer receivables.
- Supplier payables.
- Supplier credits.
- Owner withdrawals.
- Owner deposits.
- Financial transaction history.

### Unified Financial Balance

The company has one unified financial balance.

However, the administrator must be able to identify where the funds physically exist:

- Shared cash drawer.
- Bank accounts.
- InstaPay.
- Electronic wallets.
- Technician financial custody.
- Other configured company payment destinations where necessary.

The unified balance must be derived from underlying financial movements.

Do not treat internal transfers as income or expenses.

### Expenses

Admin and cashier can record general expenses by default.

Record:

- Amount.
- Description.
- Payment method.
- Date.
- Responsible employee.
- Optional related maintenance request.

Do not require expense categories.

### Owner Transactions

Support owner deposits and withdrawals separately from operational revenue and expenses.

### Financial Rules

- Purchasing inventory is not automatically an operating expense.
- Collecting outstanding debt is not new revenue.
- Internal transfers are not revenue or expenses.
- Owner deposits are not sales revenue.
- Owner withdrawals are not operating expenses.
- Refunds and returns must correctly affect revenue and financial balances.
- Warranty replacements are not new sales.
- Avoid double counting technician collections.
- Avoid double counting commissions.
- Preserve historical financial transactions.

### Profit Calculation

Direct sales gross profit:

Net sales revenue minus recorded cost of goods sold.

Maintenance gross profit:

Maintenance revenue minus consumed spare parts cost and direct maintenance expenses.

Company net profit:

Total recognized revenue minus applicable inventory costs, direct costs, commissions, and operating expenses without double counting.

Keep recognized revenue separate from actual cash collections.

### Opening Financial State

The system starts with:

- Zero company financial balance.
- No historical customer maintenance receivables.

However, allow:

- Existing inventory.
- Existing supplier payable balances.
- Existing supplier credits.

---

## 25. Employee Commissions

Do not implement a complete payroll system.

Support configurable employee compensation arrangements:

- Fixed salary.
- Commission-based compensation.
- Fixed salary plus commission.

Fixed salaries are recorded as general expenses.

Cashier commissions depend on individual agreements.

Technician commissions depend on individual agreements.

If multiple technicians participate in one maintenance request, the administrator determines each technician's commission allocation.

### Commission Rules

A commission becomes earned only after the related invoice is fully collected.

Do not automatically reverse or recalculate an already earned commission when the related invoice is subsequently cancelled or returned.

Record earned commissions and their settlement history.

Avoid creating duplicate commissions for the same qualifying transaction.

Do not implement:

- Employee advances.
- Salary deductions.
- Bonuses.
- Attendance-based payroll.
- Full payroll processing.

Employee compensation information is restricted by default to the administrator, subject to customized permissions.

The exact commission calculation basis must be confirmed before implementation.

---

## 26. Reports and Analytics

Reports are available to the administrator by default.

Support comprehensive company-wide reports.

### Required Reports

- Sales report.
- Purchase report.
- Inventory report.
- Inventory valuation report.
- Inventory movement report.
- Low-stock report.
- Damaged inventory report.
- Maintenance report.
- Home service report.
- Revenue report.
- Gross profit report.
- Net profit report.
- Expense report.
- Customer receivables report.
- Supplier payables report.
- Supplier statement.
- Financial custody report.
- Spare parts custody report.
- Returns report.
- Commission report.
- General employee financial report.

### Reporting Requirements

Support date range filtering.

Support relevant filters for each report.

Support exporting to:

- Excel.
- PDF.

Arabic PDF reports must render Arabic text correctly and support RTL layouts.

Do not implement period comparison analytics.

Do not implement individual cashier or technician performance evaluation reports.

Employee transaction history and commission records are still required for operational and financial purposes.

### Admin Dashboard

Display:

- Total revenue.
- Gross profit.
- Net profit.
- Total expenses.
- Unified financial balance.
- Customer receivables.
- Supplier payables.
- Current inventory value.
- Low-stock products.
- Active maintenance requests.
- Completed maintenance requests.
- Devices ready for delivery.
- Home service requests.
- Outstanding technician custody.
- Open customer complaints.
- Daily operational summary.

Allow the administrator to inspect the underlying records behind financial totals.

Do not use fake dashboard metrics in production.

---

## 27. Notifications

Implement in-app notifications only.

Do not implement email, SMS, or WhatsApp notifications.

### Administrator Notifications

- Low inventory.
- Increased purchase costs.
- Inventory count discrepancies.
- Cash discrepancies.
- Missing spare parts.
- Financial custody requiring review.
- Customer complaints.
- Operations requiring approval.

### Cashier Notifications

- Maintenance completed.
- Device ready for delivery.
- Requested product available.
- Technician rejected an assignment.
- Relevant maintenance updates.

### Technician Notifications

- New assigned job.
- Assignment changes.
- Spare parts issuance.
- Financial custody receipt confirmation.

Support read and unread notification states.

Prevent unnecessary duplicate notifications.

---

## 28. Audit Logs and Historical Integrity

Maintain a comprehensive audit trail for important operations.

Record:

- Employee identity.
- Action.
- Affected entity.
- Entity identifier.
- Previous values where applicable.
- New values where applicable.
- Timestamp.
- Reason where required.
- Related transaction.

Audit:

- Sales.
- Invoice modifications.
- Invoice cancellations.
- Purchases.
- Purchase modifications.
- Inventory adjustments.
- Inventory counting.
- Payments.
- Refunds.
- Returns.
- Financial transfers.
- Permission changes.
- Employee deactivation.
- Maintenance status changes.
- Technician assignments.
- Spare parts issuance.
- Financial custody.
- Barcode modifications.
- Pricing changes.
- Commission settlements.

Do not allow permanent deletion of finalized financial transactions.

Use cancellation, correction, reversal, and historical revisions instead.

Audit records must not be editable through ordinary application operations.

---

## 29. Database Design Requirements

Use Supabase PostgreSQL as the single source of truth.

Design a normalized relational database.

Use database constraints to enforce business integrity.

Use:

- Primary keys.
- Foreign keys.
- Unique constraints.
- Check constraints.
- Appropriate indexes.
- Transactional database functions.
- Reliable timestamps.
- Explicit relationships.

Use appropriate exact numeric types for money and quantities.

Never use floating-point arithmetic for financial calculations.

Store timestamps consistently and display them in Africa/Cairo timezone.

Use database-safe sequential invoice numbering.

Prevent duplicate invoice numbers during concurrent transactions.

Maintain historical transaction snapshots for:

- Product names.
- Selling prices.
- Discounts.
- Purchase costs.
- Applicable units.
- Quantities.
- Warranty information where relevant.

Do not calculate historical invoice values from current product prices.

### Suggested Database Domains

- Users and employee profiles.
- Roles and permissions.
- Employee permission overrides.
- Categories.
- Products.
- Product variants.
- Units.
- Unit conversions.
- Price lists.
- Product prices.
- Barcodes.
- Inventory batches.
- Serialized inventory.
- Inventory movements.
- Inventory counts.
- Suppliers.
- Purchase orders.
- Purchase invoices.
- Purchase invoice items.
- Supplier payments.
- Supplier credits.
- Purchase returns.
- Customers.
- Customer addresses.
- Customer complaints.
- Customer product requests.
- Cashier shifts.
- Sales invoices.
- Sales invoice items.
- Payments.
- Maintenance requests.
- Maintenance status history.
- Technician assignments.
- Maintenance diagnostics.
- Maintenance parts.
- Spare parts custody.
- Financial custody.
- Financial accounts or locations.
- Financial movements.
- Expenses.
- Owner transactions.
- Sales returns.
- Warranty replacements.
- Commission rules.
- Earned commissions.
- Commission settlements.
- Notifications.
- Audit logs.
- Application settings.

These are conceptual database domains, not a finalized table schema.

Create an ERD and review the relationships before implementing database migrations.

---

## 30. Supabase Integration and Security

Use Supabase as the managed PostgreSQL database and backend infrastructure.

Evaluate Supabase Auth for employee authentication and Supabase Storage for purchase invoice attachments.

### Authentication

- No public user registration.
- Employee accounts are created by authorized administrators.
- Secure session handling.
- Server-side authentication checks.
- Account deactivation.
- Permission enforcement.
- Secure password recovery.
- Protection against unauthorized access.

### Authorization

Implement role-based permissions with individual employee overrides.

Enable Row Level Security on exposed tables.

Apply least-privilege database access.

Enforce ownership and assigned-job restrictions.

Do not use user-editable metadata as a trusted permission source.

Ensure permission changes and account deactivation take effect reliably, including for existing sessions.

Protect sensitive columns and financial information using appropriate database and server-side access controls.

Row-level policies alone are not sufficient for protecting sensitive columns.

### Secret Management

- Never expose Supabase service-role or secret keys to browsers.
- Never commit secrets to Git.
- Use environment variables.
- Provide a safe .env.example file.
- Separate public configuration from private credentials.

### Storage

Use private storage buckets for purchase invoice attachments.

Restrict access through authorization policies.

Validate file types and sizes.

Use authorized access or signed URLs where appropriate.

### Database Security

Restrict execution permissions on database functions.

Prefer security-invoker functions.

Use privileged functions only when necessary and explicitly authorize every operation.

Protect views from bypassing intended access restrictions.

Verify Supabase security advisories before deployment.

---

## 31. Transaction Integrity and Concurrency

Multiple cashiers and technicians may perform operations simultaneously.

Prevent:

- Overselling.
- Negative inventory.
- Duplicate invoices.
- Duplicate payments.
- Duplicate commissions.
- Duplicate financial transfers.
- Double refunds.
- Duplicate stock deductions.
- Incorrect FIFO allocations.
- Lost updates.
- Unauthorized transaction modifications.

Use appropriate database transactions, row-level locking, constraints, and idempotency mechanisms.

### Critical Operations

The following operations must be atomic where they affect multiple database records:

- Finalizing a sale.
- Confirming a purchase.
- Issuing spare parts.
- Returning spare parts.
- Finalizing maintenance invoices.
- Collecting payments.
- Settling financial custody.
- Processing refunds.
- Processing returns.
- Processing warranty replacements.
- Cancelling financial transactions.
- Correcting inventory movements.
- Creating earned commissions.

If a critical operation fails, roll back all related database changes.

Do not implement a critical transaction as a series of independent client-side Supabase requests.

Use server-side orchestration and transactional PostgreSQL functions where appropriate.

---

## 32. UI/UX Design Requirements

Create a professional, clean, modern business application.

Use shadcn/ui and Tailwind CSS.

The interface must feel like a real production business system, not a generic admin dashboard.

### Design Principles

- Arabic-first.
- RTL-first.
- Clear navigation.
- Consistent typography.
- Clear status indicators.
- Accessible colors.
- Responsive layouts.
- Fast data entry.
- Minimal unnecessary clicks.
- Useful empty states.
- Clear loading states.
- Arabic error messages.
- Confirmation dialogs for destructive operations.
- Consistent forms.
- Searchable tables.
- Pagination.
- Relevant filters.

### Admin Navigation

- لوحة التحكم
- المنتجات
- المخزون
- المشتريات
- الموردين
- المبيعات
- العملاء
- الصيانة
- الكشف المنزلي
- الفنيين
- العهد
- المرتجعات
- الإدارة المالية
- المصروفات
- المديونيات
- العمولات
- التقارير
- الإشعارات
- المستخدمين والصلاحيات
- سجل العمليات
- الإعدادات

### Cashier Navigation

- نقطة البيع
- الفواتير
- العملاء
- طلبات الصيانة
- الكشف المنزلي
- المرتجعات
- التحصيلات
- المصروفات
- المخزون
- الباركود
- الورديات
- الإشعارات

### Technician Navigation

- مهامي
- طلبات الصيانة
- الكشف المنزلي
- طلب قطع الغيار
- عهدة قطع الغيار
- العهدة المالية
- الإشعارات

Navigation visibility must reflect actual employee permissions.

Do not hardcode navigation exclusively according to default roles.

---

## 33. Hardware Integration

Support:

- USB barcode scanners.
- Barcode scanners operating as keyboard input devices.
- Thermal receipt printers.
- 58 mm receipt printing.
- 80 mm receipt printing.
- Thermal barcode label printers.
- Configurable barcode label dimensions.

Support keyboard shortcuts for common POS actions.

Do not implement shortcuts for excluded features such as suspended invoices.

Investigate browser printing limitations before selecting the final printing architecture.

Automatic silent printing may require:

- Browser kiosk configuration.
- A local printing bridge.
- A supported printer integration.

Do not assume browsers can silently print to arbitrary local printers without configuration.

The exact printer models and integration method must be confirmed before implementation.

---

## 34. Testing Requirements

Implement automated tests for business-critical operations.

### Unit Tests

Cover:

- Price calculations.
- Discounts.
- Minimum selling price.
- Unit conversion.
- FIFO calculations.
- Serialized product costing.
- Profit calculations.
- Payment allocation.
- Outstanding balances.
- Commission eligibility.
- Permission evaluation.
- Maintenance state transitions.

### Integration Tests

Cover:

- Database constraints.
- Supabase RLS policies.
- Employee permission overrides.
- Sales transactions.
- Purchase transactions.
- Inventory movements.
- Spare parts custody.
- Maintenance invoicing.
- Financial custody.
- Returns.
- Refunds.
- Supplier payments.
- Financial balance calculations.

### End-to-End Tests

Cover complete business workflows for:

- Admin.
- Cashier.
- Technician.

### Mandatory Edge Cases

Test:

- Two cashiers selling the last available product simultaneously.
- Duplicate checkout submission.
- Duplicate payment submission.
- Insufficient inventory.
- Fractional quantities.
- Serialized products.
- FIFO across multiple purchase batches.
- Purchase correction after subsequent sales.
- Returning previously returned products.
- Partial maintenance payments.
- Mixed invoices with outstanding maintenance debt.
- Reopening completed maintenance.
- Technician financial custody transfers.
- Employee account deactivation.
- Unauthorized access to purchase costs.
- Unauthorized access to profits.
- Permission changes during active sessions.
- Invoice cancellation after commission eligibility.
- Printer failure after successful checkout.

Do not consider a module complete until its critical business rules are tested.

---

## 35. Performance Requirements

Optimize for a small business with multiple simultaneous employees.

Prioritize:

- Fast POS checkout.
- Fast barcode scanning.
- Efficient product search.
- Fast inventory queries.
- Efficient financial reports.
- Responsive technician interfaces.
- Reliable database transactions.

Use appropriate database indexes.

Use server-side pagination for large datasets.

Avoid unnecessary client-side data fetching.

Avoid N+1 queries.

Do not load entire transaction histories into the browser.

Do not introduce caching infrastructure until there is a demonstrated performance requirement.

Never sacrifice financial or inventory consistency for performance.

---

## 36. Infrastructure and Deployment

The system is online-only.

Supabase provides the managed PostgreSQL database and selected backend services.

ASH selected Vercel as the Next.js hosting provider on 2 December 2026. See the [decision record](DECISIONS.md).

Before configuring production hosting, evaluate:

- Monthly operating cost.
- Deployment simplicity.
- Availability.
- Database latency.
- Security.
- Backup capabilities.
- Recovery options.
- Monitoring.
- Expected employee usage.

Maintain separate development and production environments.

Use a staging environment if justified and approved.

Do not use production data for routine development testing.

Implement version-controlled database migrations.

Maintain dependency lockfiles.

Do not deploy destructive database changes without approval and an appropriate recovery plan.

Define:

- Backup frequency.
- Backup retention.
- Recovery procedures.
- Recovery time objectives.
- Recovery point objectives.
- Error monitoring.
- Production logging.

Do not assume that a particular Supabase subscription includes every backup or recovery feature.

---

## 37. Explicitly Out of Scope

Do not implement the following features:

- Multiple branches.
- Multiple warehouses.
- Public e-commerce.
- Customer portal.
- Native mobile applications.
- Offline synchronization.
- Full accounting ERP.
- Full payroll management.
- Attendance tracking.
- Employee advances.
- Employee bonuses.
- Employee salary deductions.
- Customer classifications.
- Product images.
- Device intake photographs.
- Device intake receipt printing.
- Independent customer appliance ownership records.
- Appliance compatibility databases.
- Quotations.
- Suspended sales invoices.
- Inventory reservations.
- Credit sales for direct products.
- Partial payments for direct product sales.
- Supplier advance payments.
- Supplier invoice partial payments.
- Supplier debt due-date tracking.
- Maintenance labor warranties.
- Technician calendars.
- Technician scheduling conflict detection.
- Individual employee performance reports.
- Period comparison analytics.
- WhatsApp integrations.
- Email notifications.
- SMS notifications.
- QR code management.
- Internal VAT calculation.
- Microservices.
- Kubernetes.

The absence of internal VAT calculation does not override applicable legal or regulatory obligations.

Do not introduce additional features without explicit approval.

---

## 38. Development Workflow

Do not attempt to implement the entire application in one uncontrolled coding session.

Use incremental, verifiable development phases.

### Phase 0 — Technical Discovery

- Review all business requirements.
- Identify remaining ambiguities.
- Identify conflicting requirements.
- Validate the technology stack.
- Confirm architecture.
- Confirm authentication approach.
- Confirm database access strategy.
- Confirm hosting and printing constraints.
- Produce an implementation plan.

### Phase 1 — Project Foundation

- Initialize Next.js.
- Configure TypeScript.
- Configure Tailwind CSS.
- Configure shadcn/ui.
- Configure Arabic RTL support.
- Configure Supabase integration.
- Configure environment variables.
- Establish project structure.
- Configure linting and formatting.
- Configure testing.
- Establish documentation.

### Phase 2 — Authentication and Authorization

- Employee accounts.
- Authentication.
- Roles.
- Permissions.
- Individual overrides.
- Protected routes.
- Server-side authorization.
- RLS policies.
- Audit foundation.

### Phase 3 — Product and Inventory Foundation

- Categories.
- Products.
- Variants.
- Units.
- Price lists.
- Barcodes.
- Inventory batches.
- Serial numbers.
- FIFO.
- Opening inventory.
- Inventory movements.

### Phase 4 — Purchasing and Suppliers

- Supplier management.
- Purchase orders.
- Purchase invoices.
- Goods receiving.
- Supplier payments.
- Supplier balances.
- Purchase returns.
- Attachments.

### Phase 5 — Financial Foundation and POS

- Financial movements.
- Payment methods.
- Shared company funds.
- Cashier shifts.
- POS.
- Sales invoices.
- Payments.
- Invoice printing.
- Transaction corrections.

### Phase 6 — Customer and Maintenance Management

- Customers.
- Customer addresses.
- Workshop requests.
- Home service requests.
- Technician assignments.
- Diagnostics.
- Spare parts custody.
- Maintenance invoicing.
- Deposits.
- Partial payments.
- Customer receivables.

### Phase 7 — Returns, Custody, and Commissions

- Sales returns.
- Warranty replacements.
- Refunds.
- Technician financial custody.
- Commission rules.
- Commission eligibility.
- Commission settlements.
- Expenses.
- Owner transactions.

### Phase 8 — Reports and Notifications

- Admin dashboard.
- Financial reports.
- Inventory reports.
- Maintenance reports.
- Excel exports.
- Arabic PDF exports.
- In-app notifications.

### Phase 9 — Production Readiness

- Security review.
- RLS verification.
- Concurrency testing.
- End-to-end testing.
- Hardware integration testing.
- Performance testing.
- Backup verification.
- Recovery testing.
- Deployment documentation.
- User acceptance testing.

Each phase must include implementation, validation, testing, and documentation.

Do not move to a dependent phase if its prerequisites are incomplete.

---

## 39. Required Project Documentation

Maintain the following documentation in the repository:

- README.md
- AGENTS.md
- docs/BUSINESS_REQUIREMENTS.md
- docs/TECHNICAL_REQUIREMENTS.md
- docs/ARCHITECTURE.md
- docs/DATABASE_SCHEMA.md
- docs/ERD.md
- docs/PERMISSIONS.md
- docs/BUSINESS_RULES.md
- docs/FINANCIAL_RULES.md
- docs/INVENTORY_RULES.md
- docs/MAINTENANCE_WORKFLOW.md
- docs/API_CONTRACTS.md
- docs/SECURITY.md
- docs/TESTING.md
- docs/DEPLOYMENT.md
- docs/BACKUP_AND_RECOVERY.md
- docs/ROADMAP.md
- docs/DECISIONS.md
- docs/CHANGELOG.md
- docs/OPEN_QUESTIONS.md

The approved business requirements are the primary source of truth.

Record significant technical decisions and their reasoning.

Maintain traceability between business requirements, implementation, and tests.

Update documentation whenever an approved requirement changes.

---

## 40. Instructions for the AI Coding Agent

Follow these rules throughout development:

1. Read existing project files before modifying anything.
2. Understand the business context before writing code.
3. Never silently change approved business requirements.
4. Never invent business rules without approval.
5. Identify contradictions and ask focused questions.
6. Ask only essential questions.
7. Avoid excessive discovery questions.
8. Prefer simple, maintainable solutions.
9. Use strict TypeScript.
10. Avoid unnecessary use of any.
11. Validate all external inputs.
12. Enforce permissions on the server.
13. Protect sensitive financial information.
14. Use atomic database transactions for critical operations.
15. Prevent negative inventory.
16. Prevent duplicate financial transactions.
17. Preserve historical records.
18. Never hardcode secrets.
19. Never expose privileged Supabase credentials.
20. Do not use mock data in production workflows.
21. Do not leave critical business operations as placeholders.
22. Do not claim functionality is complete without verification.
23. Run relevant tests after implementation.
24. Report failed tests and unresolved issues.
25. Keep documentation synchronized with the code.
26. Do not modify production infrastructure without explicit authorization.
27. Explain major architectural decisions before implementation.
28. Reuse existing components and business services.
29. Keep the system modular without introducing unnecessary abstraction.
30. Use Arabic for user-facing interfaces and English for technical implementation.

After completing each development phase, report:

- Completed features.
- Modified files.
- Database changes.
- Security considerations.
- Tests performed.
- Test results.
- Remaining issues.
- Assumptions made.
- Next recommended phase.

---

## 41. Outstanding Technical Decisions

The business requirements are approved, and the primary technology stack is approved.

The following decisions still require technical discovery:

- Final Next.js application structure.
- Supabase authentication implementation.
- Database access strategy.
- Database schema and ERD.
- Transactional SQL function design.
- Exact permission implementation.
- API and server action strategy.
- Vercel plan, region and production configuration.
- Supabase subscription requirements.
- Printing architecture.
- Actual printer models.
- Backup and recovery strategy.
- Monitoring and logging.
- Dependency versions.
- Testing infrastructure.
- CI/CD pipeline.

The following implementation-level business details also require targeted clarification:

- Exact commission percentages and calculation bases.
- Commission settlement workflow.
- FIFO allocation timing for maintenance spare parts.
- Treatment of historical purchase cost corrections.
- Exceptional minimum selling price overrides.
- Invoice correction rules when dependent transactions exist.
- Identification of creditors for unregistered suppliers.
- Detailed warranty replacement and refund eligibility.
- Applicable Egyptian invoicing and consumer protection requirements.

Do not reopen previously approved business decisions unless a genuine contradiction or implementation blocker exists.

---

## 42. Your First Task

Do not start coding immediately.

First, analyze this master specification and produce a concise technical discovery response containing:

1. Your understanding of ASH's business.
2. A proposed modular monolith architecture.
3. A proposed Next.js project structure.
4. A proposed Supabase integration strategy.
5. A high-level database domain model.
6. A strategy for financial and inventory transaction integrity.
7. A strategy for employee permissions and RLS.
8. The most important technical risks.
9. Any remaining critical ambiguities.
10. A phased implementation roadmap.

Ask no more than five essential questions per discovery round.

Do not repeat questions that have already been answered in this document.

After the technical architecture is approved, create the required project documentation and begin implementation incrementally.

The final objective is a secure, reliable, maintainable, production-ready Arabic business management system that accurately represents ASH's real operational workflows.

Build the system according to the approved requirements, not according to assumptions about how a generic CRM should work.