# Phase 1 — Project foundation

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 3–5, 30, 32, 34–36.

## Business review

Walk through the first minute of a cashier’s work at the counter and a technician’s work on a phone. Identify which Arabic labels and first actions employees would expect to see. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

## Entry criteria

Architecture accepted. A separate development environment is available for integration checks.

## Supabase project supplied by ASH

On 2 December 2026, ASH reported creating an empty Supabase project. The project’s intended environment, live schema and MCP authentication remain unverified.

| Setting | Supplied detail |
|---|---|
| Project reference | `tmcnjamaijrlolmokirq` |
| Project URL | `https://tmcnjamaijrlolmokirq.supabase.co` |
| Next.js public environment variables | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Direct PostgreSQL connection | Host `db.tmcnjamaijrlolmokirq.supabase.co`, port `5432`, database `postgres`, administrative role `postgres` |
| Auth verification keys | `https://tmcnjamaijrlolmokirq.supabase.co/auth/v1/.well-known/jwks.json` |
| MCP project scope | `https://mcp.supabase.com/mcp?project_ref=tmcnjamaijrlolmokirq` |

Use the framework quickstart for the planned `@supabase/supabase-js` and `@supabase/ssr` integration. Verify the session refresh implementation against the selected Next.js version during setup. The sample `todos` query is a vendor example. The separate server SDK and optional skills are reference material. Confirm the project’s intended environment before using it for integration tests.

## Deliverables

- Initialize Next.js.
- Configure TypeScript.
- Configure Tailwind CSS.
- Configure shadcn/ui.
- Configure Arabic RTL support.
- Configure Supabase integration.
- Configure environment variables.
- Establish project structure.
- Configure linting and formatting.
- Configure testing.
- Establish documentation.

Establish the Arabic RTL layout, role-specific shell structure, strict TypeScript, dependency lockfile and secret-safe configuration. Configure linting, type checks, unit tests and CI. Pin versions after checking compatibility.

## Acceptance checks

- Build from a clean checkout with development credentials.
- Verify an Arabic validation message, keyboard focus order and Cairo business dates around local midnight. Confirm no privileged key reaches the browser.

## Phase handoff

Record reproducible setup commands and actual build and test results.

Record completed work, changed files, database and security changes, tests run and their results, open issues, assumptions and the next eligible phase.

## Reference documents

[Technical Requirements](../TECHNICAL_REQUIREMENTS.md) · [Architecture](../ARCHITECTURE.md) · [Testing](../TESTING.md)
