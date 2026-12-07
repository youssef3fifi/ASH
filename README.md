# ASH Management System

ASH’s management system for its Egyptian spare-parts counter, workshop repairs and home services. Start with the master specification for approved requirements and the roadmap for the ten implementation phases.

## Local development

Use Node.js 24 and npm. Install the locked dependencies with `npm ci`, then run `npm run dev`. The local home page links to the cashier and technician interface previews. These previews accept no employee data and write no records.

For Supabase integration work, copy `.env.example` to `.env.local` and add the URL and publishable key for an isolated development instance. The supplied ASH project is for production. Vercel is the deployment target.

### Employee access

Use the hosted development project listed in the [deployment guide](docs/DEPLOYMENT.md#36-infrastructure-and-deployment). Apply the versioned Supabase migrations to that project. Set `ASH_APP_URL` to the local app origin and add that origin’s `/auth/recovery` URL to the development project’s allowed redirect URLs. Configure Auth email delivery for the addresses that will receive recovery messages.

Set the development project’s server-only `SUPABASE_SECRET_KEY` in the ignored `.env.local`. Run the one-time administrator bootstrap in a private terminal and retain the generated initial password and the eight one-time recovery codes securely. The administrator can reissue codes from the workspace. Cashiers and technicians who forget their password get a temporary one from the administrator on the employee management page.

```sh
node --env-file=.env.local scripts/bootstrap-admin.mjs admin@example.com "Administrator name"
```

Sign in at `/login` and use «إدارة الموظفين» to create cashier and technician accounts, change permissions, or deactivate accounts.

To set the existing development administrator’s password without email, run the following in a private terminal with the development project configured in `.env.local`. Enter the new password twice at the hidden prompts, then sign in at `/login`.

```sh
node --env-file=.env.local scripts/set-dev-admin-password.mjs admin@example.com
```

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
