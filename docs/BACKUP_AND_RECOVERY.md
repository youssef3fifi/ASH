# Backup and recovery

Before selecting a production plan, agree the maximum tolerable downtime (RTO), acceptable transaction loss (RPO), retention and budget with ASH. Verify the selected plan’s actual database backup and point-in-time recovery capabilities.

| Asset | Recovery requirement |
|---|---|
| PostgreSQL data and Auth identities | Choose backup frequency and retention against the agreed RPO. Restore the database into an isolated environment and verify employee links, permissions, invoices, balances and stock allocations. |
| Private purchase attachments | Back up objects separately, retain their database references and access rules, and verify an authorized employee can reopen restored files. Supabase database backups include object metadata only. |
| Application and configuration | Retain versioned application releases, migrations and dependency locks. Recover environment-specific secrets through the authorized secret-management process. |

During rehearsal, record the restore point and start time, restore both database and files, reconcile outstanding custody and receivables, test an authorized login, and check that restricted costs remain inaccessible. Compare measured downtime and transaction loss with approved targets. Record discrepancies before production authorization. [Supabase database backups](https://supabase.com/docs/guides/platform/backups)
