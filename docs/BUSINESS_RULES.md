# Sales, customers and transaction history

Apply these rules at the point of posting. The [financial rules](FINANCIAL_RULES.md) define the resulting balances and recognized costs.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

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
