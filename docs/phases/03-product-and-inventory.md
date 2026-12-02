# Phase 3 — Product and inventory foundation

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 7–10, 13, 28–31, 33–35.

## Business review

Use a real item purchased in one unit and sold in another. Trace scanning, opening stock and a count discrepancy while the counter is selling it. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

## Entry criteria

Employee access controls are verified.

## Deliverables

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

Model sellable SKUs, alternate units, price history, globally unique active barcode aliases and stock movements. Support opening stock by entry or Excel, full and partial counts, damaged stock, adjustment reasons and approval. Prepare thermal label layouts.

## Acceptance checks

- Receive ten units at EGP 2,000 and ten at EGP 2,400. Allocate twelve and verify EGP 24,800 in cost.
- Open one 100-metre roll and allocate 2.50 metres. Verify 97.50 metres remain. Reject fractional serialized units.
- Post a sale during counting. Reconcile movements and require administrator approval for the discrepancy. Opening stock creates zero supplier debt.

## Phase handoff

Reconcile available quantities, damaged quantities and lot costs against movement history. Record test evidence.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

## Reference documents

[Inventory Rules](../INVENTORY_RULES.md) · [Database Schema](../DATABASE_SCHEMA.md) · [Testing](../TESTING.md)
