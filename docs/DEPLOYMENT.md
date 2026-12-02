# Deployment requirements

Compare hosting region latency from the Cairo branch, operating cost, service availability, monitoring and recovery against ASH’s approved targets. Verify printer integration before rollout. Follow the [backup and recovery procedure](BACKUP_AND_RECOVERY.md).

Source: [ASH master specification](MASTER_SPECIFICATION.md).

## 36. Infrastructure and Deployment

The system is online-only.

Supabase provides the managed PostgreSQL database and selected backend services.

The Next.js hosting provider has not yet been approved.

Before selecting hosting, evaluate:

- Monthly operating cost.
- Deployment simplicity.
- Availability.
- Database latency.
- Security.
- Backup capabilities.
- Recovery options.
- Monitoring.
- Expected employee usage.

Maintain separate development and production environments.

Use a staging environment if justified and approved.

Do not use production data for routine development testing.

Implement version-controlled database migrations.

Maintain dependency lockfiles.

Do not deploy destructive database changes without approval and an appropriate recovery plan.

Define:

- Backup frequency.
- Backup retention.
- Recovery procedures.
- Recovery time objectives.
- Recovery point objectives.
- Error monitoring.
- Production logging.

Do not assume that a particular Supabase subscription includes every backup or recovery feature.
