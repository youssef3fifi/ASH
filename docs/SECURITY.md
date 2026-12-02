# Security controls

Effective permissions must be read from current database records for existing sessions. Separate sensitive financial fields and restrict permission to query them. Check exports, attachments and direct Data API access as well as screens.

Source: [ASH master specification](MASTER_SPECIFICATION.md).

## 30. Supabase Integration and Security

Use Supabase as the managed PostgreSQL database and backend infrastructure.

Evaluate Supabase Auth for employee authentication and Supabase Storage for purchase invoice attachments.

### Authentication

- No public user registration.
- Employee accounts are created by authorized administrators.
- Secure session handling.
- Server-side authentication checks.
- Account deactivation.
- Permission enforcement.
- Secure password recovery.
- Protection against unauthorized access.

### Authorization

Implement role-based permissions with individual employee overrides.

Enable Row Level Security on exposed tables.

Apply least-privilege database access.

Enforce ownership and assigned-job restrictions.

Do not use user-editable metadata as a trusted permission source.

Ensure permission changes and account deactivation take effect reliably, including for existing sessions.

Protect sensitive columns and financial information using appropriate database and server-side access controls.

Row-level policies alone are not sufficient for protecting sensitive columns.

### Secret Management

- Never expose Supabase service-role or secret keys to browsers.
- Never commit secrets to Git.
- Use environment variables.
- Provide a safe .env.example file.
- Separate public configuration from private credentials.

### Storage

Use private storage buckets for purchase invoice attachments.

Restrict access through authorization policies.

Validate file types and sizes.

Use authorized access or signed URLs where appropriate.

### Database Security

Restrict execution permissions on database functions.

Prefer security-invoker functions.

Use privileged functions only when necessary and explicitly authorize every operation.

Protect views from bypassing intended access restrictions.

Verify Supabase security advisories before deployment.

## 31. Transaction Integrity and Concurrency

Multiple cashiers and technicians may perform operations simultaneously.

Prevent:

- Overselling.
- Negative inventory.
- Duplicate invoices.
- Duplicate payments.
- Duplicate commissions.
- Duplicate financial transfers.
- Double refunds.
- Duplicate stock deductions.
- Incorrect FIFO allocations.
- Lost updates.
- Unauthorized transaction modifications.

Use appropriate database transactions, row-level locking, constraints, and idempotency mechanisms.

### Critical Operations

The following operations must be atomic where they affect multiple database records:

- Finalizing a sale.
- Confirming a purchase.
- Issuing spare parts.
- Returning spare parts.
- Finalizing maintenance invoices.
- Collecting payments.
- Settling financial custody.
- Processing refunds.
- Processing returns.
- Processing warranty replacements.
- Cancelling financial transactions.
- Correcting inventory movements.
- Creating earned commissions.

If a critical operation fails, roll back all related database changes.

Do not implement a critical transaction as a series of independent client-side Supabase requests.

Use server-side orchestration and transactional PostgreSQL functions where appropriate.
