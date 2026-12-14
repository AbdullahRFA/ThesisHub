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
- **D16** Evaluation produces numeric criterion averages and a numeric total out of 100; there are no letter grades. Persist unrounded values and round half up to two decimal places only when displaying marks.
- **D17** NOT-03 sends Student reminders three and one days before task, group-formation and preference deadlines. Chairmen receive retention-date reminders at the same intervals. Every event in the SRS 4.9 recipient/event table is queued for email.

## Feature 01 decisions

- `main` is the Vercel Production Branch.
- Until Feature 16, Vercel Production and Preview deployments both use the DEVELOPMENT Supabase project.
- Next.js 16 uses `proxy.ts` for request interception; do not add `middleware.ts`.
- ESLint is run directly with `eslint`; there is no `next lint` script.
- Supabase keys use the `sb_publishable_` / `sb_secret_` format. Never expose the secret key to browser code.

## Feature 02 implementation notes

- Department rows are readable by department members; Chairmen and Super Admins can read managed profiles and role assignments. Authenticated users can edit only their own profile name and photo. Department and role writes stay server-only.
- Audit rows are append-only, including for the server API role. A Super Admin seed command invites the configured first account and assigns the global `super_admin` role.
- Notifications are readable by their recipient. Recipients can update only `read_at`; server code creates records and manages email delivery state. Feature 13 adds realtime inbox updates, Resend delivery, retry claims and reminder deduplication.
- Rate-limit subjects are HMAC-SHA256 digests keyed by `RATE_LIMIT_HMAC_SECRET`; raw addresses are not stored. Limits are enforced per IP and optionally per authenticated user.
- CSRF protection requires an exact same-origin `Origin` on unsafe cookie-authenticated requests. Production should set `NEXT_PUBLIC_APP_URL` to the canonical application origin.

## Feature 03 implementation notes

- Email and Google self-registration assign a global Student role on the server. Role fields are ignored from self-registration input; invited accounts receive staff roles only through authorized server routes.
- Students may hold a global Student role before joining a portal. Student role rows may have a null department; Teacher and Chairman rows require a department.
- Successful logins are audited. A login before department membership has a null audit department. Role assignment/removal, account activation/deactivation, and department creation are audited.
- Account deactivation blocks server authorization and database RLS access while preserving account and thesis records.
- Login, signup, OAuth, reset, invitation, and department creation endpoints use the shared rate limiter.

## Feature 04 implementation notes

- Student official records use unique student ID and registration number constraints. Authenticated clients have read-only access; only authorized server routes import or verify CGPA. Student profile edits do not accept CGPA. Chairman CGPA changes write audit entries with before/after values and a reason.
- CSV imports use the exact header `student_id,registration_number,email,batch,cgpa` and validate every row before record upsert. They may precede account creation; a later Student account with the matching email is linked by a database trigger. A validation or uniqueness conflict applies no student records and returns line-numbered errors where the conflicting row is known.
- Shared department tags join to student skills/interests and teacher research areas through `student_tags` and `teacher_tags`.
- `upload_files` is the shared metadata/status table for photos, submissions and task attachments. Storage is private; only server-issued signed upload/download URLs are used. Downloads require status `clean`.
- ClamAV is required for file availability. `CLAMAV_HOST`/`CLAMAV_PORT` configure its TCP INSTREAM interface. Without a working scanner, files remain blocked. The cron route uses `CRON_SECRET`; setup is documented in `supabase/README.md`.
- The profile photo path is server-written only; users cannot change `profiles.photo_url` directly through RLS.
- Individual CGPA verification is exposed in the Chairman student-record workspace and through the same audited server route; the UI never writes official values directly.

## Feature 05 implementation notes

- Portal join codes use cryptographically random bytes. Only their SHA-256 hashes are stored; the raw code is returned once at creation. Link and code share expiry and revocation checks.
- Students matching a linked official student record by department and batch are activated immediately. Other Student accounts enter `pending` until the department Chairman approves or rejects them.
- `teacher_sessions` stores session-specific capacity and availability. Teacher updates are limited to their own enrollment; a Chairman manages any enrolled teacher's value.
- Portal rubric values are stored as JSON and API input must total exactly 100. Evaluator mode is recorded per criterion: supervisor, other teachers or both.
- Rule changes after Setup are audited and announced to active members. Ranking method is editable only while the portal is in Setup.

## Feature 06 implementation notes

- One `group_members` unique constraint per `(session_id, student_user_id)` enforces BR-03. A database trigger locks the portal row while membership is added and enforces its `group_size_limit`; invitation acceptance is one server-only transaction.
- The invitation acceptance transaction changes the selected invitation, adds the member, and cancels that student's other pending invitations in the same portal. Competing accepts serialize on the portal row; the membership constraint also prevents cross-group races.
- Invitations inherit `group_deadline` as `expires_at`; expired invitations are marked when group data is read or acted on. Membership creation, invitation acceptance and confirmation also check portal state and server-side deadlines. A passed preference deadline locks student membership changes.
- Chairman membership changes use a server-only database function and require an API reason. The server writes the shared audit entry and notifies affected members. Database size and one-group constraints remain active for Chairman changes.
- Maximum group size 1 creates a normal one-person group, which can confirm and proceed to preferences. The API and database reject invitations for such portals.
- Student membership changes stop when the portal preference deadline passes. A missing group deadline means invitations do not expire by time; closed or locked groups still reject acceptance.

## Feature 07 implementation notes

- Preference lists are replaced in one server-only database transaction. `preferences` has unique `(group_id, teacher_user_id)` and `(group_id, rank)` constraints; authenticated clients may read their group's list but cannot write it directly.
- The transaction checks the portal deadline with database server time, requires a confirmed group, allows only available teachers enrolled in that portal, caps the required minimum at the available teacher count (D9), and moves the group to Active.
- `groups.preference_submitted_at` records the final successful submission instant in UTC for allocation tie-breaking. The interface displays deadlines and submission times in the department time zone (D15); the database remains authoritative if a browser clock differs.
- Every successful initial submission or edit is audited and notifies all current group members. No new environment variables were needed, so `.env.example` is unchanged.

## Feature 08 implementation notes

- The allocation engine accepts only eligible, confirmed portal groups. Callers block the run when any eligible member's CGPA is unverified (D8) and provide current load calculated from that portal's allocations (D7); the pure function does not query the database or infer eligibility.
- An unallocated result has `teacherId: null` and a reason. The engine does not change group state, preserving D5; persistence creates the allocation record and leaves the current state intact.
- Capacity and current load are non-negative safe integers. Teachers already at or above capacity receive no new assignments, and zero-capacity teachers are never used for ratio calculation.
- Load ratios are compared by integer cross multiplication. Group averages use exact decimal arithmetic from the supplied CGPA numbers rather than floating-point division.

## Feature 09 implementation notes

- Allocation persistence stores one run-local record per eligible group, including teacherless results and the engine's reason. A teacherless group retains its existing state until a Chairman publishes a teacher override.
- Run snapshots contain allocation inputs and are readable only by department Chairmen because they include CGPA. Student and Teacher RLS reads expose allocation rows only when the run is Published.
- A portal row lock serializes run, discard, override and publish operations. The database also has one-live-run uniqueness and locks student profiles/records and teacher-session capacity rows while creating a draft. Publish and override recheck current capacity against allocation records for that portal.
- Publication changes the run status and assigned group states in one transaction. Failure leaves the run in Draft and group states unchanged. The ranking method is locked by a database trigger after publication.
- Published assignment changes use the same override endpoint and require an audit reason; draft overrides do not notify Students or Teachers.

## Feature 10 implementation notes

- A published allocation's teacher is the group's supervisor. Only that assigned Teacher may create, edit, delete/cancel tasks or advance the stage; Students can read their own group's task list and progress. The database exposes authenticated reads under RLS and denies authenticated task writes.
- Group stages start at Proposal and advance in the SRS order. Current-stage open tasks block advancement; cancelled tasks do not. Advancement also requires active task weights to total exactly 100%.
- Active task weights may be below 100% while tasks are being planned but cannot exceed 100%, including across concurrent writes. Progress is the sum of approved task weights only; a group exposes `weightsComplete` separately to show whether final progress can be evaluated.
- Feature 11 will set task approval and submission state. Until then, approved statuses are exercised only by test fixtures; no approval endpoint is exposed here.
- Task attachments use the existing `task_attachment` upload purpose and private ClamAV scan pipeline. Downloads remain unavailable until scan status is clean and the requester is a group member or assigned supervisor.
- Teacher task forms display task deadlines in the department's time zone and convert entered deadlines to UTC before submission.
- No new environment variables were added, so `.env.example` is unchanged.

## Feature 14 implementation notes

- No new decisions were needed. Dashboard counts and report rows use published allocations, portal capacity, approved-task progress and published evaluation results. Chairman report endpoints accept only `allocation`, `workload` or `marks`; an optional portal ID must belong to the Chairman's department. CSV formula protection and PDF pagination are implemented in shared report utilities.
- No new environment variables were added; `.env.example` is unchanged.

## Feature 15 implementation notes

- Retention deletion leaves the `academic_sessions` row as a `data_deleted` tombstone, preserving the existing SRS session state. It removes portal thesis rows, related notifications, upload metadata and private storage objects, while retaining user accounts and append-only audit entries (D14).
- Deletion requires a Chairman to type `DELETE <portal name>`. A persistent private manifest and progress index support retries. A database write barrier locks the portal when the manifest is captured so new groups, tasks, evaluation records or uploads cannot appear after the file list is frozen.
- There is no automatic deletion job. The existing secret-protected Supabase Cron reminder route sends a deduplicated 14-day warning; three-day and one-day warnings remain enabled (D11/D17).
- Portal retention date controls use the department time zone and convert to UTC for storage (D15). The Chairman can download allocation, workload and published marks CSVs in a JSON export before deletion.
- Audit record identifiers are text to support both UUID records and compound identifiers. Audit rows remain append-only and are never included in retention deletion.

## Feature 16 implementation notes

- No new product decisions or endpoints were added. Anonymous users are redirected before protected page rendering; server page and API authorization remains authoritative.
- The shared UI theme is light-only because no dark-mode behavior was previously defined. Reduced-motion preferences are respected.
