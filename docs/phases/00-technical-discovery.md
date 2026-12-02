# Phase 0 — Technical discovery

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 2–6, 9–10, 24, 29–31, 33, 36, 38–42.

## Business review

Trace one recent branch transaction across the employees who handled it. Identify the records they kept and where stock, money or responsibility changed hands. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

ASH confirmed the intended home-repair workflow on 2 December 2026 (Cairo). The technician records the cash payment on the repair request. The branch workflow gives the customer no acknowledgment at collection. Fiscal requirements for that step remain open. When the cashier finalizes the invoice, ASH automatically applies the recorded advance from the same repair request. The cashier confirms each amount physically handed over. Any remainder stays in the technician's custody until a later handover. See master sections 18, 21, 22 and 31.

## Entry criteria

The master specification and the architecture decision are available.

## Deliverables

- Review all business requirements.
- Identify remaining ambiguities.
- Identify conflicting requirements.
- Validate the technology stack.
- Confirm architecture.
- Confirm authentication approach.
- Confirm database access strategy.
- Confirm hosting and printing constraints.
- Produce an implementation plan.

Review the domain relationships, permission boundaries and financial posting examples with the people responsible for each workflow. Record unresolved choices against their first affected phase.

## Acceptance checks

- Trace a counter sale, a repair deposit and a technician handover from source document to stock and money movements.
- Identify who supplies fiscal, printer, historical correction and recovery decisions. Record evidence or an open question for each.

### Design review results

| Scenario | Expected result |
|---|---|
| Counter sale under master sections 9, 10 and 14 | A cashier in an active shift sells one in-stock unit for EGP 250 cash. The committed invoice links to one unit of stock issued with its FIFO cost or serial cost, one EGP 250 drawer receipt and an audit event. The sale requires full payment. |
| Confirmed repair advance | The EGP 500 collection is linked to the job and posts to technician custody once. Finalizing the EGP 800 invoice applies that advance once and leaves an EGP 300 customer balance. Any consumed parts use the original issue allocations. |
| Confirmed partial cash handover | The cashier records EGP 400 received. The same transfer reduces technician custody by EGP 400 and increases drawer cash by EGP 400. Technician custody remains EGP 100 and the customer still owes EGP 300. |

The [conceptual ERD](../ERD.md) and [command contracts](../API_CONTRACTS.md) were reviewed against these design examples. Runtime verification belongs to the implementing phases. Official documentation confirms support for the planned [Next.js App Router setup](https://nextjs.org/docs/app/getting-started/installation), [Supabase server-side sessions](https://supabase.com/docs/guides/auth/server-side/creating-a-client) and [shadcn/ui RTL direction](https://ui.shadcn.com/docs/rtl). The approved architecture, authentication approach and implementation order are in the [decision record](../DECISIONS.md) and [roadmap](../ROADMAP.md).

The [open decisions](../OPEN_QUESTIONS.md) track the remaining evidence. The accountant supplies the fiscal determination, branch staff supply the printer inventory, and ASH supplies the historical correction policy and deployment and recovery targets. These owners describe who needs to supply the evidence. Individual names and specific constraints remain pending.

## Phase handoff

Phase 0 design review is recorded. The review updated the phase guide, decision record, ERD notes, command contracts, open questions and handoff. No database or security configuration changed. The examples were reviewed against the specification, and `git diff --check` passed. Runtime, permission, concurrency and live Supabase checks remain pending. Phase 1 starts with its own business review, followed by setup after ASH confirms that review.

## Reference documents

[Architecture](../ARCHITECTURE.md) · [ERD](../ERD.md) · [Open Questions](../OPEN_QUESTIONS.md)
