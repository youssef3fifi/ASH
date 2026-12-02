# ASH Management System

ASH’s management system for its Egyptian spare-parts counter, workshop repairs and home services. Start with the master specification for approved requirements and the roadmap for the ten implementation phases.

## Local development

Use Node.js 24 and npm. Install the locked dependencies with `npm ci`, then run `npm run dev`. The local home page links to the cashier and technician interface previews. These previews accept no employee data and write no records.

For Supabase integration work, copy `.env.example` to `.env.local` and add the URL and publishable key for an isolated development instance. The supplied ASH project is for production. Vercel is the deployment target.

Run `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test` and `npm run build`. To run the browser checks, install Chromium with `npx playwright install chromium` and run `npm run test:e2e`.

## Start here

- [Current progress and agent handoff](PROGRESS.md)
- [Master project specification](docs/MASTER_SPECIFICATION.md)
- [Implementation roadmap](docs/ROADMAP.md)
- [Open decisions](docs/OPEN_QUESTIONS.md)
- [Decision record](docs/DECISIONS.md)
- [Project changelog](docs/CHANGELOG.md)

## Business operations

- [Business requirements](docs/BUSINESS_REQUIREMENTS.md)
- [Sales, customers and transaction history](docs/BUSINESS_RULES.md)
- [Inventory rules](docs/INVENTORY_RULES.md)
- [Financial rules](docs/FINANCIAL_RULES.md)
- [Maintenance workflow](docs/MAINTENANCE_WORKFLOW.md)

## Technical design

- [Technical requirements](docs/TECHNICAL_REQUIREMENTS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database design requirements](docs/DATABASE_SCHEMA.md)
- [Conceptual entity relationships](docs/ERD.md)
- [Application command contracts](docs/API_CONTRACTS.md)
- [Employee permissions](docs/PERMISSIONS.md)
- [Security controls](docs/SECURITY.md)

## Verification and operations

- [Testing and acceptance](docs/TESTING.md)
- [Deployment requirements](docs/DEPLOYMENT.md)
- [Backup and recovery](docs/BACKUP_AND_RECOVERY.md)
