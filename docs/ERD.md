# Conceptual entity relationships

Review these relationships before schema migrations. Entity names describe business records. The physical schema, indexes and function signatures belong to subsequent phase reviews.

```mermaid
erDiagram
    AUTH_USER ||--|| EMPLOYEE : identifies
    ROLE ||--o{ EMPLOYEE : defaults
    EMPLOYEE ||--o{ PERMISSION_OVERRIDE : receives
    EMPLOYEE ||--o{ SHIFT : opens
    PRODUCT ||--|{ SKU : offers
    SKU ||--o{ UNIT_CONVERSION : converts
    SKU ||--o{ BARCODE : identifies
    SKU ||--o{ COST_LAYER : stocks
    COST_LAYER ||--o{ SERIAL_UNIT : identifies
    SUPPLIER o|--o{ PURCHASE_INVOICE : supplies
    PURCHASE_INVOICE ||--|{ PURCHASE_LINE : contains
    PURCHASE_LINE o|--o{ COST_LAYER : establishes
    COST_LAYER ||--o{ STOCK_MOVEMENT : values
    CUSTOMER ||--o{ CUSTOMER_ADDRESS : uses
    CUSTOMER ||--o{ JOB : requests
    JOB ||--o{ ASSIGNMENT : records
    EMPLOYEE ||--o{ ASSIGNMENT : receives
    JOB ||--o{ PART_ISSUE : requires
    PART_ISSUE ||--|{ ISSUE_ALLOCATION : contains
    COST_LAYER ||--o{ ISSUE_ALLOCATION : supplies
    JOB ||--o{ DEPOSIT : receives
    CUSTOMER ||--o{ SALES_INVOICE : billed
    SALES_INVOICE ||--|{ INVOICE_LINE : contains
    JOB o|--o{ INVOICE_LINE : billed_on
    INVOICE_LINE ||--o{ COST_ALLOCATION : costs
    COST_LAYER ||--o{ COST_ALLOCATION : supplies
    ISSUE_ALLOCATION o|--o{ COST_ALLOCATION : consumed_from
    INVOICE_LINE ||--o{ RETURN_LINE : reverses
    PAYMENT ||--|{ PAYMENT_ALLOCATION : applied
    SALES_INVOICE ||--o{ PAYMENT_ALLOCATION : collects
    SALES_INVOICE ||--o{ COMMISSION_EARNING : qualifies
    EMPLOYEE ||--o{ COMMISSION_EARNING : earns
    FUND_LOCATION ||--o{ FUND_MOVEMENT_ENTRY : affected
```

- The cash customer supplies the invoice identity for an anonymous counter sale. A traceable creditor is required on an unpaid purchase, including when the supplier has no full profile.
- An opening inventory entry can establish a layer without a purchase. Serialized movements retain their individual serial. An issue allocation identifies the job, technician, lot or serial, and quantity.
- Link a pre-invoice deposit to its job, original collection and subsequent invoice application. The collection identifies the technician and its funds movement. A confirmed partial handover transfers only the received amount from technician custody to the drawer and leaves the invoice balance intact. See the confirmed [Phase 0 example](phases/00-technical-discovery.md#design-review-results).
- One operational event ties its audit entry and stock or funds movements to the source record. Both sides of an internal transfer share the same event.
- A home visit can link to a subsequent workshop request. Reopening preserves prior status events, assignments and invoices. See [database design requirements](DATABASE_SCHEMA.md) for the other domains.
