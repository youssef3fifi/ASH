# Deployment requirements

Compare hosting region latency from the Cairo branch, operating cost, service availability, monitoring and recovery against ASH’s approved targets. Verify printer integration before rollout. Follow the [backup and recovery procedure](BACKUP_AND_RECOVERY.md).

Source: [ASH master specification](MASTER_SPECIFICATION.md).

## 36. Infrastructure and Deployment

The system is online-only.

Supabase provides the managed PostgreSQL database and selected backend services.

ASH selected Vercel for Next.js on 2 December 2026. Use the Next.js framework preset and the Node.js major version declared in `package.json`. Configure production and non-production environment variables separately.

| Environment | Supabase project reference | API URL |
|---|---|---|
| Development | `otjiidenyfwehxpeaycr` | `https://otjiidenyfwehxpeaycr.supabase.co` |
| Production | `tmcnjamaijrlolmokirq` | `https://tmcnjamaijrlolmokirq.supabase.co` |

Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` from the same project. Local `.env.local` uses development. Vercel's Production environment uses the production project when deployed. For routine CLI development, link `otjiidenyfwehxpeaycr`.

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
