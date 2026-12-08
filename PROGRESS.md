# ASH project handoff

**Checkpoint · 7 December 2026 (Cairo).** Phases 1 and 2 are complete and merged. Phase 3 (product and inventory) is implemented on branch `phase-3-product-and-inventory`, applied on development and its database acceptance test passed there. The screens have not yet been clicked through live.

## What the next agent inherits

| Work | Last verified state |
|---|---|
| Requirements and planning | The [master specification](docs/MASTER_SPECIFICATION.md) matches the supplied original. All 21 required documents and all ten [phase guides](docs/ROADMAP.md) are present. Their acceptance checks describe future work. |
| Architecture | The [decision record](docs/DECISIONS.md) captures the Next.js modular monolith, Supabase access strategy, and how stock and money movements are posted. The [conceptual ERD](docs/ERD.md) and [command contracts](docs/API_CONTRACTS.md) were reviewed against the Phase 0 scenarios. |
| Implementation | [Phase 2](docs/phases/02-authentication-and-authorization.md) adds Arabic employee login, recovery and account administration, protected routes, and database permissions and audit history. [Phase 3](docs/phases/03-product-and-inventory.md) adds the item catalog, price lists, barcodes, FIFO stock lots, the movement ledger, opening stock and Excel import, adjustments, damaged stock, counts and label printing. Phases 4–9 are unstarted. A visual refresh (7 December, branch `claude/project-thread-2yeh0c`) adds the Cairo font, lucide icons, a branded header with the signed-in employee and sign-out, a split login layout, colored status messages, role and status badges, and permissions grouped by module. It changes no server actions or form fields. |
| Supabase | ASH confirmed `otjiidenyfwehxpeaycr` for development and `tmcnjamaijrlolmokirq` for production. The Phase 2 employee access and deferred provisioning migrations are applied on development. The server-only development key is in the ignored local env file. Both disposable Auth accounts and their application records were removed after the live test. |
| Verification | Type checking, lint, formatting, the Webpack production build, 16 unit tests, four Chrome tests and hosted SQL policy tests passed. Live Chrome and signed-in Data API checks passed for provisioning, login, same-session revocation and deactivation. A hosted recovery token allowed a password change and sign-in with the new password. Recovery email delivery remains unverified. |

## Resume here

1. Phase 3: sign in to development as the administrator, add an item with a roll unit, record opening stock, run a partial count and print a label, then let ASH review the screens. Record the result in the [Phase 3 handoff](docs/phases/03-product-and-inventory.md#implemented-on-7-december-2026). The label printer model is still open.
1. Phase 2 review fixes (7 December) are merged into `main`, applied on development and verified live (see the [Phase 2 handoff](docs/phases/02-authentication-and-authorization.md#review-fixes-on-7-december-2026)). Password resets without email were added the same day (administrator-set temporary passwords and administrator recovery codes). Email recovery was then removed at ASH's request. ASH now wants all work done in the local checkout `E:\ASH`; ASH commits and pushes.
2. ASH requested a way to sign in without recovery email after Supabase rate-limited sending. The [development administrator password command](README.md#employee-access) uses Supabase Auth Admin and masked local input. Its live account lookup and mismatched-password guard passed. On request, the separate development cashier was given shorter login credentials (`cashier@example.com`) and its sign-in was verified again. ASH kept it as a test account on 7 December with a new password. Four banned `phase2-live-*` technicians from the live check remain on development.
3. Consult the updated [open questions](docs/OPEN_QUESTIONS.md) at the affected phases. Fiscal receipt requirements, branch printers, historical corrections and recovery targets still need ASH input. Record confirmed answers in the [decision record](docs/DECISIONS.md).

## Keep this handoff current

Before handing work to another agent, update the date, active phase and exact stopping point above. Link the changed files, record checks actually run and their results, and name any pending decision or failed check. Replace the resume steps with the first unfinished action and its prerequisites. Keep the detailed phase scope in the roadmap so this page stays short.
