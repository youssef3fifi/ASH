# Phase 0 — Technical discovery

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 2–6, 9–10, 24, 29–31, 33, 36, 38–42.

## Business review

Trace one recent branch transaction across the employees who handled it. Identify the records they kept and where stock, money or responsibility changed hands. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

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

## Phase handoff

Architecture, ERD, decisions and roadmap are ready for review. Record ERD review before writing schema migrations.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

## Reference documents

[Architecture](../ARCHITECTURE.md) · [ERD](../ERD.md) · [Open Questions](../OPEN_QUESTIONS.md)
