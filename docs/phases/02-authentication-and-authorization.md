# Phase 2 — Authentication and authorization

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 6, 28–31, 34.

## Business review

Walk through a cashier covering another employee’s duties. Establish which exceptional actions the administrator grants, what the cashier can see, and when access ends. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

## Entry criteria

Foundation passes and the access model and ERD have been reviewed.

## Deliverables

- Employee accounts.
- Authentication.
- Roles.
- Permissions.
- Individual overrides.
- Protected routes.
- Server-side authorization.
- RLS policies.
- Audit foundation.

Provision employees through authorized administration. Implement login, recovery, deactivation, role templates, overrides, assigned-job and invoice ownership checks, and append-only security audit history.

## Acceptance checks

- Using an existing session, revoke a permission and then deactivate the employee. Verify the next protected read and write are denied.
- Exercise the same policies through direct database API access. Check another cashier’s invoices, unassigned jobs, costs and profits.
- Prevent creation of a second administrator or self-granted privileges.

## Phase handoff

Retain role-by-operation test results and the effective permission matrix.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

## Reference documents

[Permissions](../PERMISSIONS.md) · [Security](../SECURITY.md) · [ERD](../ERD.md)
