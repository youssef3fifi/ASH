# Phase 9 — Production readiness

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 30–36, 38–41.

## Business review

Walk through an outage during a busy shift. Establish how much downtime and transaction loss ASH can tolerate and what employees must verify before reopening the counter. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

## Entry criteria

Critical workflows pass in isolation. Obtain branch hardware, fiscal decisions, approved hosting and recovery targets.

## Deliverables

- Security review.
- RLS verification.
- Concurrency testing.
- End-to-end testing.
- Hardware integration testing.
- Performance testing.
- Backup verification.
- Recovery testing.
- Deployment documentation.
- User acceptance testing.

Validate employee journeys, concurrent posting, RLS, Arabic printing, data recovery, branch latency, deployment and rollback. Restore database and private attachment files into an isolated environment.

## Acceptance checks

- Run concurrent checkout, duplicate payment, refund and custody cases using distinct sessions.
- Test receipt and label output on branch printers, then scan the printed labels.
- Measure recovery time and data loss against ASH’s approved targets. Reconcile restored balances and open attachments.

## Phase handoff

Record actual results, exceptions, branch acceptance and explicit production authorization before rollout.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

## Reference documents

[Deployment](../DEPLOYMENT.md) · [Backup And Recovery](../BACKUP_AND_RECOVERY.md) · [Security](../SECURITY.md) · [Testing](../TESTING.md)
