# Inventory rules

At issue, record the exact FIFO layer or serial in custody for the technician and job. Consumption uses those allocations. Invoice finalization recognizes consumed cost once. A confirmed unused return restores availability against its original layer.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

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
