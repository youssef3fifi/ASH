# Financial rules

At opening, company funds and historical maintenance receivables are zero. Existing stock, supplier payables and supplier credits can be entered. Opening a cashier shift does not add funds.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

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
