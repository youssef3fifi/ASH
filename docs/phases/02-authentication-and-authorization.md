# Phase 2 — Authentication and authorization

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 6, 28–31, 34.

## Business review

Walk through a cashier covering another employee’s duties. Establish which exceptional actions the administrator grants, what the cashier can see, and when access ends. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

ASH confirmed on 6 December 2026 that the afternoon cashier signs in with their own account, opens their own shift and posts sales under their own name. The handover creates no permission grant. When a customer presents a morning invoice, the afternoon cashier refers it to the administrator.

For acceptance, while the afternoon cashier is signed in, their lookup for a morning cashier’s invoice is denied. Their own invoices remain accessible. Individual administrator grants and revocations remain available under master specification section 6.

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

### Implemented on 6 December 2026

The [employee access migration](../../supabase/migrations/20261206175125_phase_2_employee_access.sql) and [deferred provisioning migration](../../supabase/migrations/20261206180140_phase_2_defer_auth_provisioning.sql) are applied on development project `otjiidenyfwehxpeaycr`. They add employees, role-based permission defaults, employee overrides and an append-only application audit trail. Provisioning validates Auth's final application metadata and creates the employee and audit rows before the Auth transaction commits. Protected routes verify Auth identity and then read the current employee record. Database authorization checks the same active status and permissions on each protected operation.

The app provides Arabic login, password recovery, an employee workspace and administrator account management. [Local setup](../../README.md#employee-access) covers administrator bootstrap and recovery configuration.

| Verification | Result |
|---|---|
| Application checks | Webpack production build, type checking, lint, formatting, 16 unit tests and four Chrome tests passed. Browser checks covered signed-out redirects and an invalid recovery link. |
| Cashier policy | [Hosted rollback-only SQL test](../../supabase/tests/phase_2_employee_access.sql) confirmed that a cashier can access their own invoice, cannot access another employee’s invoice by default, has no default cost or profit access, and cannot grant their own permissions. It verified that revocation and deactivation apply to the same authenticated identity. |
| Technician policy | The same test confirmed access to an assigned job and denial for another technician’s or unassigned jobs. Invoice and job tables arrive in their implementing phases. These tests exercise the predicates those policies will use. |
| Administrator policy | The same test verified controlled provisioning, individual grants and denials, deactivation, prevention of a second administrator, and protected audit history. The test transactions retained no fixture accounts. |
| API and live Auth | An anonymous employee Data API request returned HTTP 401. In Chrome a disposable development administrator signed in and created a cashier. The cashier signed in, reached the employee workspace and was denied administrator access. Signed-in Data API calls verified record isolation, grants, same-token revocation and deactivation. A generated recovery token verified password change and sign-in with the new password without sending email. The disposable accounts and application records were removed. |

The permanent development administrator was created for ASH’s confirmed email and verified by signing in. ASH added the local recovery callback to the Supabase Auth redirect list. Phase 2 remains open for verification of the recovery email and callback through the app. After recovery verification, begin the [Phase 3 business review](03-product-and-inventory.md).

### Review fixes on 7 December 2026

- The [technician collection migration](../../supabase/migrations/20261207185956_phase_2_technician_collection.sql) adds `finance.collect_assigned` and `finance.start_handover` for technicians and the `can_collect_repair_job` predicate. Cashiers keep company-wide `finance.collect` and `finance.receive_custody`.
- The [administrator overrides migration](../../supabase/migrations/20261207190009_phase_2_administrator_overrides.sql) lets the administrator receive individual grants, such as returns, as ASH confirmed. Employee management stays administrator-only.
- Deactivation also bans the Supabase Auth user, which blocks sign-in, token refresh and recovery. Reactivation lifts the ban. Auth changes first, so a failed record update can be retried with the same button.
- Changing a password always requires the current password (or the administrator's temporary one).
- New passwords are limited to 72 UTF-8 bytes, Supabase's bcrypt limit, in the browser and on the server. An Arabic letter counts as two bytes.

### Password resets without email (7 December 2026)

Supabase's email rate limit blocked recovery testing, so ASH chose resets that need no email. ASH then removed email recovery entirely the same day: `/recover` is the administrator's recovery-code page and the `/auth/recovery` callback is gone.

- On the employee management page, the administrator sets a temporary password for a cashier or technician. Their sessions end, and every protected page sends them to change it at the next sign-in.
- The administrator recovers their own account with one-time recovery codes on `/recover`. Eight codes are printed when the administrator is bootstrapped and can be reissued from the workspace after confirming the current password. Only SHA-256 hashes are stored. A used code ends the administrator's sessions.
- The [password reset migration](../../supabase/migrations/20261207200000_phase_2_password_resets.sql) adds the `must_change_password` flag, the recovery-code table and audited operations for resets, password changes and code use.

| Verification on 7 December | Result |
|---|---|
| Static checks | Type checking, lint, formatting, the production build, 21 unit tests and six Chrome tests passed. |
| Database | All three migrations are applied on development. The rolled-back [SQL policy test](../../supabase/tests/phase_2_employee_access.sql) passed, including technician collection scope, an administrator grant, the forced change after a reset and single-use recovery codes. |
| Live Auth and app | A scripted check against development passed 14 of 14 steps. A banned employee could not sign in, refresh an old session or use a recovery link, and could sign in again after unbanning. In the app, a wrong current password was rejected, the correct one changed the password, 37 Arabic letters were blocked, and a recovery-link session changed the password without the current one. Its `amr` claim was `otp`. |
| No-email resets | A second live check passed 7 of 7 steps. A temporary password sent the employee to change it at sign-in, kept the workspace blocked until then, and cleared the requirement afterwards. A wrong recovery code was refused. Redeeming a valid code was verified only in the SQL test, so the development administrator's password was not changed. |

## Reference documents

[Permissions](../PERMISSIONS.md) · [Security](../SECURITY.md) · [ERD](../ERD.md)
