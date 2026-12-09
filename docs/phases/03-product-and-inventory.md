# Phase 3 — Product and inventory foundation

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 7–10, 13, 28–31, 33–35.

## Business review

Use a real item purchased in one unit and sold in another. Trace scanning, opening stock and a count discrepancy while the counter is selling it. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

ASH answered the review on 7 December 2026 and confirmed the summary the same day:

| Topic | ASH’s answer | Requirement |
|---|---|---|
| Rolls (cable, pipe) | Bought as rolls, sold by the metre or as a whole roll at the same rate per metre. Prices are stored per base unit; a roll sells at 100 × the metre price. | 7, 8 |
| Opening stock | No existing stock list (paper or none), so entry is by hand. Purchase cost is known for most items. Excel import is still provided. | 9 |
| Serial numbers | No serial-tracked items for now. Serial tracking stays available per item and is off by default. | 7, 10 |
| Price lists | Retail (قطاعي), technician (فنيين) and wholesale (جملة). | 8 |
| Minimum price | The administrator sets it per item. It guards the final selling price at checkout; list prices such as technician or wholesale may be lower ([follow-up migration](../../supabase/migrations/20261207203948_phase_3_list_prices_below_minimum.sql), after ASH could not save an item). | 8 |
| Damaged stock | Decided case by case. Damaged stock is kept apart until the administrator writes it off or restores it. Supplier returns arrive with Phase 4. | 9 |
| Manual adjustments | The administrator and cashiers the administrator grants (`inventory.adjust`). Count differences always need administrator approval. | 6, 9 |
| SKUs and labels | Automatic SKUs like `ASH-00123`. The label printer model is still unknown; standard thermal sizes and a custom size are offered. | 13 |

**Exception:** if a sale happens while a count is open, the count uses the stock at the moment each item is counted, so the sale creates no false shortage. Any remaining difference waits for the administrator.

**Acceptance example:** receive 10 units at EGP 2,000 and 10 at EGP 2,400, sell 12, and the cost is EGP 24,800. Cut 2.50 m from a 100 m roll and 97.50 m remain.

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

### Implemented on 7 December 2026

Work is on branch `phase-3-product-and-inventory`.

**Database.** The [catalog migration](../../supabase/migrations/20261207202318_phase_3_catalog.sql) adds hierarchical categories, units (piece, metre, kilo, gram, roll, box and custom units), product families for variants, products with automatic SKUs, alternate units with conversion factors, price lists with price history, and barcodes. An active barcode value resolves to exactly one product and unit; deactivated values stay as history. Internal barcodes are EAN-13 in the in-store range `20…`. The [inventory migration](../../supabase/migrations/20261207202456_phase_3_inventory.sql) adds stock lots (FIFO layers, one lot per serial), an append-only movement ledger, idempotent stock operations, opening stock (single entry and all-or-nothing import), manual adjustments with reasons, damaged stock, and full or partial counts. A [follow-up migration](../../supabase/migrations/20261207203948_phase_3_list_prices_below_minimum.sql) lets list prices sit below the minimum price. All three are applied on development project `otjiidenyfwehxpeaycr`.

**How stock moves.** Every command locks the product row, so concurrent sales, counts and adjustments on one item run one at a time. `ash_private.take_stock` allocates the oldest lots first (or the named serials) and returns the lots and costs; Phase 5 sales and Phase 6 custody will store those as cost of goods sold. Quantities are in the base unit with two decimals; serialized items accept whole numbers only. Stock cannot go negative.

**Counts.** A count snapshots the start quantity. Recording an item stores the available stock at that moment as the expected quantity. On approval (administrator only) each difference is applied to current stock: shortages leave the oldest lots, surpluses enter a new lot at the latest cost. A serialized item with a count difference must be corrected with a manual adjustment that names the serials.

**Permissions.** New `inventory.adjust` (administrator by default; grant to chosen cashiers) covers adjustments, marking damage and counting. `inventory.manage` (administrator) covers the catalog, opening stock and damaged write-offs. New `inventory.print_labels` (administrator and cashier). Every active employee can see items, prices and quantities. Costs, lot values and raw lots and movements need `finance.read_costs`.

**Screens** (Arabic, under «المخزون والأصناف»): stock list with search by name, SKU or scanned barcode and low-stock filter; new item; item page with stock actions, barcodes, variants, prices, price history, FIFO lots and movement history; categories, units and price lists; opening stock with Excel (.xlsx or CSV) template and import; counts; label printing with common thermal sizes, a custom size and optional price.

| Verification | Result |
|---|---|
| Application checks | Type checking, lint, formatting, 35 unit tests (input parsing, Excel and CSV reading, import mapping, EAN-13 and Code 128) and the production build passed. |
| Database acceptance | The [rollback-only SQL test](../../supabase/tests/phase_3_product_and_inventory.sql) passed on a local PostgreSQL 16 and on the development project. It covers the EGP 24,800 FIFO cost, the 97.50 m roll remainder, rejection of fractional serialized quantities, a sale during an open count with administrator-only approval, opening stock posting no supplier document, idempotent retries, barcode conflicts and history, damage and write-off permissions, cost hiding from cashiers, all-or-nothing import, and lot balances reconciling with the movement ledger. No fixtures remained. |
| Live screens | Not yet clicked through in a browser against development. |

**Open items.** Label printer model and paper size (see [open questions](../OPEN_QUESTIONS.md)). Supplier returns of damaged stock and purchase cost warnings arrive with Phase 4. Count surpluses for items with no stock history enter at zero cost.


### Hands-on check on 9 December 2026

Signed in to development as the administrator: added «سلك نحاس اختبار يدوي» sold by the metre with a 100-metre roll, recorded 2 rolls of opening stock, ran a partial count (195 m, a 5 m shortage) and approved it, and previewed a 38 × 25 mm label. All worked. Fixed on branch `phase-5-hands-on-fixes`: after saving a count line the table kept the old values until a reload. Still open: on a new item the price and alert labels say «للقطعة» until it is saved, and a label for an item without a barcode prints only the name and code.

## Reference documents

[Inventory Rules](../INVENTORY_RULES.md) · [Database Schema](../DATABASE_SCHEMA.md) · [Testing](../TESTING.md)
