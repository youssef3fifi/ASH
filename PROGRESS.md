# ASH project handoff

**Checkpoint · 2 December 2026 (Cairo).** Phase 0 is recorded in commit `da9e75c`. ASH confirmed the [Phase 1 business workflow](docs/phases/01-project-foundation.md#business-review) and selected Vercel. The foundation builds locally. Phase 1 still needs the isolated Supabase integration check.

## What the next agent inherits

| Work | Last verified state |
|---|---|
| Requirements and planning | The [master specification](docs/MASTER_SPECIFICATION.md) matches the supplied original. All 21 required documents and all ten [phase guides](docs/ROADMAP.md) are present. Their acceptance checks describe future work. |
| Architecture | The [decision record](docs/DECISIONS.md) captures the Next.js modular monolith, Supabase access strategy, and how stock and money movements are posted. The [conceptual ERD](docs/ERD.md) and [command contracts](docs/API_CONTRACTS.md) were reviewed against the Phase 0 scenarios. |
| Implementation | Phase 1 has a Next.js workspace, Arabic RTL development previews, Supabase client setup, and a local and CI test suite. Phases 2–9 are unstarted. Migrations and deployment are pending. |
| Supabase | ASH designated the [supplied project](docs/phases/01-project-foundation.md#supabase-project-supplied-by-ash) for production and authorized direct work on it. Its public Auth endpoint returned HTTP 200. The connector denied project access. The developer environment remains pending. The database password appeared in chat. Its rotation by the project owner is pending confirmation. |
| Verification | The locked install, strict type checking, lint, formatting, production build, 16 unit tests and two browser checks passed. The production build returned 404 for both previews. The isolated development connection remains pending. See the [Phase 1 verification record](docs/phases/01-project-foundation.md#verification). |

## Resume here

1. Obtain an isolated Supabase development endpoint and its publishable key. Verify the Phase 1 build and connectivity with that configuration, then record the result in the [phase guide](docs/phases/01-project-foundation.md#verification). After Phase 1 closes, start the [Phase 2 business review](docs/phases/02-authentication-and-authorization.md).
2. Consult the updated [open questions](docs/OPEN_QUESTIONS.md) at the affected phases. Fiscal receipt requirements, branch printers, historical corrections and recovery targets still need ASH input. Record confirmed answers in the [decision record](docs/DECISIONS.md).

## Keep this handoff current

Before handing work to another agent, update the date, active phase and exact stopping point above. Link the changed files, record checks actually run and their results, and name any pending decision or failed check. Replace the resume steps with the first unfinished action and its prerequisites. Keep the detailed phase scope in the roadmap so this page stays short.
