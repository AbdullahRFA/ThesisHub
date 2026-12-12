# Decisions

These decisions fill gaps in the SRS and apply from Feature 01. The SRS remains the source of truth.

- **D1** A seed script creates the first Super Admin. Super Admin manages departments and invites Chairmen. Chairmen invite teachers. One person may be both.
- **D2** The Chairman adds teachers to a portal during setup or later.
- **D3** A student working alone is a group of one. It confirms, then ranks teachers.
- **D4** Portal setup chooses who marks each criterion (supervisor, others or both). Named evaluators are assigned per group after allocation is published.
- **D5** An unallocated group gets an allocation record with no teacher and keeps its current state. The Chairman resolves it by override, or by changing capacity and running again before publication.
- **D6** After publication there are no new runs for that portal. Changes are made by override, with a reason, audit entry and notification.
- **D7** Allocation uses the per-portal capacity (`teacher_sessions`). Current load is always calculated from allocations for that portal.
- **D8** An allocation run is blocked, with a list of names, while any member of an eligible group has an unverified CGPA.
- **D9** If the minimum preference count exceeds the number of available teachers, the number of available teachers is the effective minimum.
- **D10** Every uploaded file, including photos, uses one upload pipeline and must pass a ClamAV scan before download. Never send files to public scanning sites.
- **D11** Frequent jobs (email retry, reminders, scan retry, retention warning) use Supabase Cron calling a secret-protected route. Vercel Hobby cron runs only once a day.
- **D12** Add the tables the SRS implies: departments, tags, teacher and student tag links, task attachments, current stage on groups, and others when needed.
- **D13** The endpoints in SRS 7.2 are the minimum. Add others with the same conventions and list them all in `docs/API.md`.
- **D14** Retention deletion removes the portal's thesis records and files. It keeps user accounts and audit entries, including the record of the deletion.
- **D15** Store times in UTC, show them in the department's time zone, and check deadlines with server time.

## Feature 01 decisions

- `main` is the Vercel Production Branch.
- Until Feature 16, Vercel Production and Preview deployments both use the DEVELOPMENT Supabase project.
- Next.js 16 uses `proxy.ts` for request interception; do not add `middleware.ts`.
- ESLint is run directly with `eslint`; there is no `next lint` script.
- Supabase keys use the `sb_publishable_` / `sb_secret_` format. Never expose the secret key to browser code.

## Feature 02 implementation notes

- Department rows are readable by department members; Chairmen and Super Admins can read managed profiles and role assignments. Authenticated users can edit only their own profile name and photo. Department and role writes stay server-only.
- Audit rows are append-only, including for the server API role. A Super Admin seed command invites the configured first account and assigns the global `super_admin` role.
- Notifications are readable by their recipient. Recipients can update only `read_at`; server code creates records and manages email delivery state.
- Rate-limit subjects are HMAC-SHA256 digests keyed by `RATE_LIMIT_HMAC_SECRET`; raw addresses are not stored. Limits are enforced per IP and optionally per authenticated user.
- CSRF protection requires an exact same-origin `Origin` on unsafe cookie-authenticated requests. Production should set `NEXT_PUBLIC_APP_URL` to the canonical application origin.

## Feature 03 implementation notes

- Email and Google self-registration assign a global Student role on the server. Role fields are ignored from self-registration input; invited accounts receive staff roles only through authorized server routes.
- Students may hold a global Student role before joining a portal. Student role rows may have a null department; Teacher and Chairman rows require a department.
- Successful logins are audited. A login before department membership has a null audit department. Role assignment/removal, account activation/deactivation, and department creation are audited.
- Account deactivation blocks server authorization and database RLS access while preserving account and thesis records.
- Login, signup, OAuth, reset, invitation, and department creation endpoints use the shared rate limiter.
