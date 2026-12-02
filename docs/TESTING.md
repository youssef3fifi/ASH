# Testing and acceptance

Use Vitest for calculation rules, an isolated Supabase database for transaction and RLS integration tests, and Playwright for employee workflows. Run database races in independent sessions and assert the committed document, inventory and fund totals.

The [roadmap](ROADMAP.md) maps each phase to numbered requirements. Each phase guide contains acceptance scenarios. At implementation time add the test path, run date, result and unresolved failures to the corresponding phase record. Scenarios in this baseline are planned tests.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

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
