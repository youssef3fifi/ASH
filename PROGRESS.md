# ASH project handoff

**Checkpoint · 2 December 2026 (Cairo).** ASH confirmed the [Phase 0 home-repair workflow](docs/phases/00-technical-discovery.md#business-review). The Phase 0 design review traced a counter sale, an advance and a partial handover. The next action is the Phase 1 business review.

## What the next agent inherits

| Work | Last verified state |
|---|---|
| Requirements and planning | The [master specification](docs/MASTER_SPECIFICATION.md) matches the supplied original. All 21 required documents and all ten [phase guides](docs/ROADMAP.md) are present. Their acceptance checks describe future work. |
| Architecture | The [decision record](docs/DECISIONS.md) captures the Next.js modular monolith, Supabase access strategy, and how stock and money movements are posted. The [conceptual ERD](docs/ERD.md) and [command contracts](docs/API_CONTRACTS.md) were reviewed against the Phase 0 scenarios. |
| Implementation | Phases 1–9 are unstarted. The workspace contains documentation only. Application setup, migrations, automated tests, CI and deployment are pending. |
| Supabase | ASH supplied [project connection details](docs/phases/01-project-foundation.md#supabase-project-supplied-by-ash) and described the project as empty. Live connectivity, schema and environment designation are unverified. The database password appeared in chat. Its rotation by the project owner is pending confirmation. |
| Verification | Phase 0 design examples were checked against the master specification and `git diff --check` passed. Runtime and database acceptance checks remain pending. |

## Resume here

1. Start the [Phase 1 — Project foundation](docs/phases/01-project-foundation.md) business review before setup. Use clickable questions as requested and follow the [review and confirmation process](docs/ROADMAP.md#business-review-before-each-phase).
2. Consult the updated [open questions](docs/OPEN_QUESTIONS.md) at the affected phases. Fiscal receipt requirements, branch printers, historical corrections and recovery targets still need ASH input. Record confirmed answers in the [decision record](docs/DECISIONS.md).

## Keep this handoff current

Before handing work to another agent, update the date, active phase and exact stopping point above. Link the changed files, record checks actually run and their results, and name any pending decision or failed check. Replace the resume steps with the first unfinished action and its prerequisites. Keep the detailed phase scope in the roadmap so this page stays short.
