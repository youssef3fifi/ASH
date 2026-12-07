# Phase 1 — Project foundation

[Roadmap](../ROADMAP.md) · [Master specification](../MASTER_SPECIFICATION.md), sections 3–5, 30, 32, 34–36.

## Business review

Walk through the first minute of a cashier’s work at the counter and a technician’s work on a phone. Identify which Arabic labels and first actions employees would expect to see. Follow the [phase interview and confirmation process](../ROADMAP.md#business-review-before-each-phase).

ASH confirmed the following business workflow on 2 December 2026.

- A cashier who signs in without an open shift sees «فتح وردية» first. They count the shared cash drawer and enter the amount as their opening balance. Sales require an open shift. Recording the opening balance leaves company funds unchanged (master sections 15 and 32).
- A technician opens «طلبات الصيانة» on their phone and sees the repair requests assigned to them. With no assigned requests, the screen displays «مفيش طلبات صيانة متسندة ليك دلوقتي» (master sections 4, 30 and 32).
- The supplied Supabase project is for production. Phase 1 integration tests will use a separate development environment (master sections 34 and 36).

For the acceptance example, a cashier with no open shift counts EGP 500 and records it on «فتح وردية». The shift records EGP 500 while the shared drawer balance stays the same. A technician with no assignments sees the agreed empty-state message on «طلبات الصيانة». Phase 1 establishes the Arabic RTL screens. Live employee access and shift posting are verified in their implementing phases.

## Entry criteria

Architecture accepted. A separate development environment is available for integration checks.

## Development Supabase project

On 6 December 2026 ASH chose its unused project `otjiidenyfwehxpeaycr` (URL `https://otjiidenyfwehxpeaycr.supabase.co`, region eu-west-1) as the isolated development environment. Copy its URL and publishable key from the Supabase dashboard into `.env.local`. Never use the production project for tests.

## Supabase project supplied by ASH

On 2 December 2026, ASH reported creating an empty Supabase project, designated it for production and authorized direct work on it. Its public Auth metadata endpoint returned HTTP 200. The Supabase connector denied access to the table list, branch list and publishable keys, so the live schema and authenticated connectivity remain unverified. Integration tests require an isolated development environment. Phase 1 setup changes no hosted resources.

| Setting | Supplied detail |
|---|---|
| Project reference | `tmcnjamaijrlolmokirq` |
| Project URL | `https://tmcnjamaijrlolmokirq.supabase.co` |
| Next.js public environment variables | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Direct PostgreSQL connection | Host `db.tmcnjamaijrlolmokirq.supabase.co`, port `5432`, database `postgres`, administrative role `postgres` |
| Auth verification keys | `https://tmcnjamaijrlolmokirq.supabase.co/auth/v1/.well-known/jwks.json` |
| MCP project scope | `https://mcp.supabase.com/mcp?project_ref=tmcnjamaijrlolmokirq` |

Use the framework quickstart for the planned `@supabase/supabase-js` and `@supabase/ssr` integration. Verify the session refresh implementation against the selected Next.js version during setup. The sample `todos` query is a vendor example. The separate server SDK and optional skills are reference material.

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

### Implemented on 2 December 2026

- The [workspace](../../package.json) uses Node.js 24, the Next.js App Router, strict TypeScript, Tailwind CSS and RTL shadcn/ui configuration. It includes the cashier and technician development previews under `src/app/preview`, common layout components under `src/components`, and Cairo date and Supabase client utilities under `src/lib`.
- The [README](../../README.md#local-development) covers the locked install, environment variables and verification commands. The [GitHub Actions workflow](../../.github/workflows/ci.yml) is configured for pull requests and pushes to `main`. Vercel is the approved hosting provider.
- The sample configuration contains only variable names for the Supabase URL and publishable key. Next.js rejects a secret key supplied as public configuration before compiling. Production-mode requests to both preview routes returned HTTP 404. No hosted schema, production data or Vercel resources changed.

### Verification

| Check | Result |
| --- | --- |
| Locked install and local production build | `npm ci`, `npm run typecheck` and `npm run build` passed with Node.js 24.22.3. The build used no hosted credentials. npm reported ESLint plugin peer version warnings. ESLint passed with zero warnings. |
| Formatting and unit tests | Prettier passed. All 16 Vitest tests passed, including Cairo midnight boundaries in winter and summer, Arabic balance input, and rejection of a secret key in public configuration. |
| Browser tests | Both Playwright checks passed in Chrome. The cashier can tab from the balance field to the button and receives Arabic feedback. The technician sees the confirmed empty state at 375 px without horizontal scrolling. The initial run timed out during cold compilation on the local drive. |
| Production preview guard | `/` returned HTTP 200 and both `/preview` routes returned HTTP 404. A build with a test secret in the public configuration failed before compiling. |
| Hosted development Supabase | On 6 December 2026, ASH designated project `otjiidenyfwehxpeaycr` for development. Auth settings returned HTTP 200 with its publishable key and HTTP 401 with an invalid test key. A read-only SDK request for a deliberately absent relation returned PostgREST `PGRST205`, confirming Data API connectivity. No hosted records or schema changed. |
| Development-configured production build | `next build --webpack` passed on 6 December 2026 with Node.js 24.22.3 and the development Supabase configuration. Turbopack’s CSS worker failed locally. The publishable configuration is saved in the ignored `.env.local` file. The locked install, type checking, lint and all 16 unit tests passed. Prettier passed with automatic line endings for the Windows checkout. |

Phase 1 verification completed on 6 December 2026. The next phase is [Phase 2 — Authentication and authorization](02-authentication-and-authorization.md), starting with its own business review. Live employee sign-in and permissions belong to Phase 2. Shift posting is scheduled for Phase 5 and assigned repair requests for Phase 6.

## Reference documents

[Technical Requirements](../TECHNICAL_REQUIREMENTS.md) · [Architecture](../ARCHITECTURE.md) · [Testing](../TESTING.md)
