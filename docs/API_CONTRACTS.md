# Application command contracts

These are design contracts for future Server Actions and database functions. They describe the caller-visible behavior before SQL or HTTP signatures are selected.

| Command | Required context and input | Successful result |
|---|---|---|
| Confirm purchase | Purchasing permission, delivery lines and units, costs, discounts, freight treatment, settlement, creditor for unpaid goods | One confirmed invoice with received layers or serials and linked funds movement or payable |
| Finalize sale | Active employee and shift, price list, lines, quantities, serials, discounts, tenders, customer where required | One invoice number, historical line snapshots, cost allocations and posted payments |
| Issue or return repair parts | Authorized issuer or receiver, job, technician, SKU, quantity and original allocation on return | Identified custody movements and updated availability |
| Finalize repair invoice | Cashier approval, job, consumed issue allocations, service charges and any new payments | Invoice with the eligible advance from the same job applied once, recognized parts cost and traceable maintenance receivable |
| Collect or hand over funds | Authorized actor, source job for a pre-invoice collection or existing invoice or deposit, payment location, amount and cashier receipt confirmation for handovers | Linked collection and payment record or a linked internal transfer of the confirmed amount, with audit record |
| Return, replace or correct | Original document and eligible lines, serials, condition, settlement, actor and required reason | Linked reversal, revision or replacement with reconciled stock and funds |

Every critical command validates input and current access inside a single database transaction. Use an idempotency key scoped to the operation and requester. An identical retry returns the existing result. Reject reuse with different input. Derive actor identity, costs, authoritative totals, invoice number and timestamps on the server or database.

An insufficient quantity, invalid transition or failed permission check leaves no partial posting. Map failures to Arabic employee messages. Route Handlers for downloads recheck access and apply the same filters as the on-screen view. Printing reads the committed version by identity. See [historical integrity and concurrency](BUSINESS_RULES.md).
