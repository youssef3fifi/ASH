# Database design requirements

The [conceptual ERD](ERD.md) records relationships for review. The physical schema and migrations are future phase deliverables.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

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
