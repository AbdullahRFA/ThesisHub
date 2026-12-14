# Administrator guide

## Super Admin

Use the seeded Super Admin account to create departments and invite Chairmen. Set the department time zone correctly; all stored timestamps are UTC and deadlines are displayed in that time zone. Use the audit viewer to review administrative changes.

## Chairman

1. Invite Teachers and Students, import official student records, and verify CGPA before allocation.
2. Create a portal with its group limit, deadlines, ranking method, preference minimum, teacher capacity, rubric and evaluator mode.
3. Enroll available Teachers and create an expiring invitation link/code. Review pending Student membership requests.
4. Review groups and preferences. Resolve unverified CGPA before creating an allocation draft. Review warnings and draft reasons before publication.
5. After publication, use reason-required overrides for assignment corrections. The portal cannot run a second allocation after publication.
6. Appoint evaluators, review reports and audit entries, set retention dates, export records before deletion, and confirm deletion only when ready.

Destructive membership changes, allocation overrides, published mark amendments and portal deletion require a reason or explicit confirmation. Keep the reason specific enough for the audit record.

## Operational jobs

Configure secret-protected Supabase Cron for notification delivery, reminders and file scans. Confirm ClamAV is private and reachable before enabling file availability. Monitor failed email delivery, scan retries and Cron responses; never make uploaded objects public to work around a scan failure.
