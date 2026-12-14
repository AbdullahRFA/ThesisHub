# Backup and restore runbook

SRS NFR-06 requires daily backups and a restore test each session, with a recovery point of no more than 24 hours and recovery within four hours. Confirm the selected Supabase plan and project settings actually provide those guarantees before production release.

## Before an incident

- Record the production Supabase project reference, Vercel project, recovery contacts and current migration version in the private operations record.
- Confirm the database backup schedule, retention period and storage object recovery method in the Supabase dashboard.
- Keep required secrets in the approved secret manager; do not put them in this repository or an exported backup.

## Restore exercise

1. Select a dated backup and record its timestamp and expected recovery point.
2. Restore into an isolated non-production Supabase project. Never overwrite production for an exercise.
3. Verify the restored migration version, account and portal counts, RLS behavior, audit history, private object availability and application health.
4. Measure elapsed restore time and record data loss against NFR-06.
5. Delete the isolated restore only after the result is reviewed and the exercise record is retained.

## Incident recovery

1. Appoint an incident lead and preserve relevant deployment, database and audit logs.
2. Restore the latest suitable backup into an isolated project first. Validate data and access policies before changing application environment variables.
3. Coordinate database and private storage recovery. A database restore alone does not prove that uploaded objects are recoverable.
4. Switch traffic only after the isolated restore passes the checks above. Record the chosen recovery point and user impact.
5. Rotate credentials if exposure is suspected and verify Cron, ClamAV and notification delivery after recovery.

The project has not yet run a production restore exercise; plan-specific restore commands and object-recovery procedures must be completed with the chosen provider before release.
