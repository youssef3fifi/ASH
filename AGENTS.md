# Working on ASH

Read [the current handoff](PROGRESS.md) when starting or resuming work. Reconcile it with the working tree and the user's latest request. Update it at handoff with the last verified result and the next unfinished action.

Follow the [approved master specification](docs/MASTER_SPECIFICATION.md), the [phase roadmap](docs/ROADMAP.md) and the [decision record](docs/DECISIONS.md). Record unresolved business rules in [open questions](docs/OPEN_QUESTIONS.md). Review the [conceptual ERD](docs/ERD.md) before schema migrations. Build every screen to the [simple screens guideline](docs/UX_GUIDELINES.md) and run its checklist before a phase is done.

Before beginning **every phase, including Phase 0**, interview the user about the business workflow. Follow the [phase business review](docs/ROADMAP.md#business-review-before-each-phase). Resume an existing interview from the [handoff](PROGRESS.md). Begin the phase’s work after the user confirms the resulting business summary.

## 40. Instructions for the AI Coding Agent

Follow these rules throughout development:

1. Read existing project files before modifying anything.
2. Understand the business context before writing code.
3. Never silently change approved business requirements.
4. Never invent business rules without approval.
5. Identify contradictions and ask focused questions.
6. Ask only essential questions.
7. Avoid excessive discovery questions.
8. Prefer simple, maintainable solutions.
9. Use strict TypeScript.
10. Avoid unnecessary use of any.
11. Validate all external inputs.
12. Enforce permissions on the server.
13. Protect sensitive financial information.
14. Use atomic database transactions for critical operations.
15. Prevent negative inventory.
16. Prevent duplicate financial transactions.
17. Preserve historical records.
18. Never hardcode secrets.
19. Never expose privileged Supabase credentials.
20. Do not use mock data in production workflows.
21. Do not leave critical business operations as placeholders.
22. Do not claim functionality is complete without verification.
23. Run relevant tests after implementation.
24. Report failed tests and unresolved issues.
25. Keep documentation synchronized with the code.
26. Do not modify production infrastructure without explicit authorization.
27. Explain major architectural decisions before implementation.
28. Reuse existing components and business services.
29. Keep the system modular without introducing unnecessary abstraction.
30. Use Arabic for user-facing interfaces and English for technical implementation.

After completing each development phase, report:

- Completed features.
- Modified files.
- Database changes.
- Security considerations.
- Tests performed.
- Test results.
- Remaining issues.
- Assumptions made.
- Next recommended phase.
