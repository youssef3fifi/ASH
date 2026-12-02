# ASH project handoff

**Checkpoint · 2 December 2026 (Cairo).** The Markdown baseline is complete. The [Phase 0 business review](docs/phases/00-technical-discovery.md) is awaiting the user's first example. The conceptual ERD is ready to compare with that workflow.

## What the next agent inherits

| Work | Last verified state |
|---|---|
| Requirements and planning | The [master specification](docs/MASTER_SPECIFICATION.md) matches the supplied original. All 21 required documents and all ten [phase guides](docs/ROADMAP.md) are present. Their acceptance checks describe future work. |
| Architecture | The [decision record](docs/DECISIONS.md) captures the Next.js modular monolith, Supabase access strategy, and how stock and money movements are posted. The [conceptual ERD](docs/ERD.md) is drafted. Its review outcome is still open. |
| Implementation | Phases 1–9 are unstarted. The workspace contains documentation only. Application setup, migrations, automated tests, CI and deployment are pending. |
| Supabase | ASH supplied [project connection details](docs/phases/01-project-foundation.md#supabase-project-supplied-by-ash) and described the project as empty. Live connectivity, schema and environment designation are unverified. The database password appeared in chat. Its rotation by the project owner is pending confirmation. |
| Verification | The documentation baseline was checked against the required file list, the original specification and local Markdown links. Application and database acceptance checks have yet to run. |

## Resume here

1. Run `git status --short --branch` and inspect the files named by the latest user request. At this checkpoint the documentation is in the working tree on `main`, awaiting a commit.
2. Continue the Phase 0 interview from this opening question: “Think of the last home repair where a customer paid the technician before the cashier finalized the invoice. What did the technician record, and how did the cashier later match that payment to the repair?” If there is no recent example, use the intended workflow. Follow up on any gap, summarize the agreed example, and record the user's confirmation in the phase guide. Then trace the agreed workflow through the [ERD](docs/ERD.md) and [command contracts](docs/API_CONTRACTS.md).
3. Consult [open questions](docs/OPEN_QUESTIONS.md) when work reaches the affected feature. Fiscal receipt requirements, branch printers, historical corrections and recovery targets still need ASH input. Record confirmed answers in the [decision record](docs/DECISIONS.md).
4. When moving to [Phase 1 — Project foundation](docs/phases/01-project-foundation.md), conduct its own [business review](docs/ROADMAP.md#business-review-before-each-phase) before setup. Apply the same workflow to every subsequent phase.

## Keep this handoff current

Before handing work to another agent, update the date, active phase and exact stopping point above. Link the changed files, record checks actually run and their results, and name any pending decision or failed check. Replace the resume steps with the first unfinished action and its prerequisites. Keep the detailed phase scope in the roadmap so this page stays short.
