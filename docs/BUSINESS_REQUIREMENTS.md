# Business requirements

The full numbered [master specification](MASTER_SPECIFICATION.md) governs business behavior. Use the [business rules](BUSINESS_RULES.md), [inventory rules](INVENTORY_RULES.md), [financial rules](FINANCIAL_RULES.md) and [maintenance workflow](MAINTENANCE_WORKFLOW.md) for the operational detail.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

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
