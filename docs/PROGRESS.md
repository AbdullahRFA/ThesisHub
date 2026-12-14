# Project progress

## Fix: Student portal join privileges

**Status:** migration and privilege checks committed; database verification and application are deferred.

- The terminal showed `POST /api/sessions/join` returning 500 after join-code creation succeeded. The join handler reads the student's imported batch from `student_records` and upserts `session_members`; service-role access for these operations was missing.
- Added migration `202612140035_student_join_service_access.sql` and pgTAP checks in `supabase/tests/025_student_join_service_access.test.sql`. Role checks, portal-state checks and batch matching remain in the server handler.
- Docker is unavailable, so database reset and pgTAP are deferred. No hosted database was changed; apply the migration only after local database verification passes.
- No API contract, product decision, or environment variable changed; `docs/API.md`, `docs/DECISIONS.md`, and `.env.example` need no edits.

## Fix: Join-code service permissions

**Status:** migration and privilege checks committed; database verification and application are deferred.

- The server log showed repeated `POST /api/sessions/:id/join-codes` responses with status 500. The route reads, inserts and returns a join code; revocation reads and updates it. `session_join_codes` had no `service_role` grants for these operations.
- Added migration `202612140034_join_code_service_access.sql` and pgTAP checks in `supabase/tests/024_join_code_service_access.test.sql` for SELECT, INSERT and UPDATE. Server-side role and department checks remain in place.
- Docker is unavailable, so database reset and pgTAP are deferred. No hosted database was changed; apply the migration only after local database verification passes.
- No API contract, product decision, or environment variable changed; `docs/API.md`, `docs/DECISIONS.md`, and `.env.example` need no edits.

## Fix: Portal service write privileges

**Status:** migration and privilege checks committed; database verification and application are deferred.

- The terminal showed `POST /api/sessions` returning 500. The API error formatter intentionally hides raw database errors; migration review identified the cause: the server-authorized portal create/edit routes use `service_role`, but `academic_sessions` had no `INSERT` or `UPDATE` grant. The prior dashboard fix granted only `SELECT`.
- Added migration `202612140033_portal_service_writes.sql` and pgTAP checks in `supabase/tests/023_portal_service_writes.test.sql` for both permissions. Server-side authorization remains in place.
- Docker is unavailable, so database reset and pgTAP are deferred. Per the release workflow, no hosted database was changed; apply the migration only after local database verification passes.
- No API contract, product decision, or environment variable changed; `docs/API.md`, `docs/DECISIONS.md`, and `.env.example` need no edits.

## Fix: Portal creation error reporting

**Status:** API error mapping corrected; database verification was not run.

- Portal uniqueness is scoped to department and batch, not portal name. The create endpoint previously reported every database insert failure as a duplicate, obscuring unrelated settings or server errors.
- Duplicate-key errors now explain the department/batch rule; database check-constraint failures return an invalid-settings response, and unrelated database errors use the standard internal-error response. No schema or product-policy change was made.

## Fix: Student dashboard service-role table privileges

**Status:** fix implemented on `fix/dashboard-service-role-read-grants`; migration application is deferred.

- Live, read-only checks against the configured Supabase project showed `permission denied for table` on `academic_sessions`, `teacher_sessions`, `session_members`, `groups` and `group_members` when queried with the server's `sb_secret_` client. These missing SELECT grants caused the dashboard error after Google login.
- Added migration `202612140032_dashboard_service_reads.sql` granting SELECT on those dashboard tables to `service_role`, plus pgTAP privilege checks in `supabase/tests/022_dashboard_service_reads.test.sql`. The application still performs role checks and scopes server queries; authenticated table grants and RLS policies are unchanged.
- Docker is unavailable, so database reset and pgTAP could not run. Per the release workflow, the hosted DEVELOPMENT database remains unchanged until local database verification is complete. The migration must be applied before the dashboard recovers in that hosted project.

## Feature 16: Quality, accessibility and release readiness

**Status:** implementation complete on `feature/16-release`; full release gates remain open, and production/hosted databases remain unchanged.

- Added public-route E2E coverage for Student registration navigation, network failure recovery, mobile/tablet/desktop overflow, client console errors, and anonymous redirects across every role page. Proxy redirects unauthenticated protected-page requests before rendering; layouts and API checks remain in place. Corrected CSP style directives; the public-page browser suite is clean on development and production servers.
- Fixed auth forms that stayed busy after fetch/network failures. Added shared design tokens, responsive card/form treatment, higher-contrast muted text, keyboard focus/skip navigation, purposeful transitions and reduced-motion support.
- Added route-by-route review and requirement traceability in `docs/QA-AUDIT.md`, plus deployment, backup/restore, administrator and user guides. No new product decision or environment variable was required.
- Authenticated end-to-end journeys, full WCAG 2.2 AA review, Firefox/WebKit testing, 500-user API load testing, local database reset/pgTAP/RLS and generated types remain open. Docker is unavailable; production provider configuration and backup/restore evidence also remain outstanding. See `docs/QA-AUDIT.md`.
- Final checks: `npm run lint`, `npm run typecheck`, `npm test` (100 tests/19 files), `npm run build`, Playwright Chromium E2E (6 split tests on development; 5 before split on production) passed. The allocation benchmark test passed its 1,000-group × 100-teacher, under-2-second bound.
- Hosted DEVELOPMENT and Production were not changed. Do not deploy or apply migrations before the deferred database and operational checks pass.

## Feature 15: Audit viewer and records retention

**Status:** implementation complete on `feature/15-retention-audit`; hosted databases remain unchanged.

- Added a read-only, filtered, paginated audit viewer and API. Chairmen are restricted to their department; Super Admin can view all departments. Actor profiles are resolved server-side and times display in each department's time zone.
- Corrected `audit_logs.record_id` to text because existing events use compound record identifiers. Confirmed AUD-01 coverage for login, role/portal/member changes, join codes, CGPA, allocation, evaluator appointments, task/submission/mark changes and deletion.
- Added Chairman retention-date editing in department time, the 14-day warning through the existing Supabase Cron reminders route, and an audited pre-deletion JSON download containing allocation, workload and published marks CSVs.
- Added explicit typed confirmation and a restartable, 100-file-batch deletion flow. A transactionally captured file manifest and database write barrier prevent later portal writes from escaping deletion. Thesis records, related notifications and private file objects are removed; accounts, audit history and a `data_deleted` portal tombstone are retained. No automatic deletion job exists.
- Added pgTAP coverage for compound audit IDs, deleted portal cleanup, retained deletion audit, and isolation/write blocking for a second portal. Added a unit test for the 14-day reminder key.
- Commits: `5f4c1bd` audit viewer; `7469d2f` audit record ID correction; `a51df99` retention date/reminder; `59f568d` export; `cc66c48` confirmed restartable deletion; `10c9b4d` portal isolation tests; `c63be0e` audit profile/timezone fix; `2da32a1` Super Admin viewer; `6468f85` portal notification cleanup.
- No new environment variables; `.env.example` documents the existing `CRON_SECRET` use. Hosted DEVELOPMENT remains unchanged.
- Verification: `npm run lint`, `npm run typecheck`, `npm test` (100 tests across 19 files), Playwright E2E (2 Chromium tests) and `npm run build` passed. Local Supabase reset, pgTAP/RLS execution and generated database types are deferred because Docker is unavailable. Run the full database verification phase before applying migrations to hosted DEVELOPMENT.

## Feature 14: Dashboards and reports

**Status:** implementation complete on `feature/14-dashboards`. No schema or environment changes were needed; hosted databases remain unchanged.

- Student dashboard shows each group state, published supervisor, approved-task progress, portal deadlines in department time and the Student's published marks. Teacher dashboard shows assigned/evaluator groups, pending submitted work, average approved progress and per-portal capacity use. Chairman dashboard shows department and portal group totals, average progress and teacher load/capacity.
- Added Chairman-only allocation, workload and published marks downloads in CSV and paginated PDF. Optional portal scope is checked against the Chairman's department. Dashboard and report totals share the same aggregation and approved-task progress calculation. CSV cells are quoted and formula-leading input is neutralized.
- Added dashboard loading, empty and error states with responsive metric cards and group details.
- Added tests for role and department scope, matching dashboard/export counts, CSV formula injection and multi-page PDF row completeness.
- Commits: `d373ef5` Student dashboard; `81523e4` Teacher dashboard; `33cfa89` Chairman statistics/workload; `c86a463` CSV exports; `69ce235` PDF exports; `868c6e9` report tests; `8b61a7f` PDF text wrapping; `79cbf8f` assigned-group review scope.
- `.env.example` is unchanged because no new configuration is required. No new decisions were needed.
- Verification: `npm run lint`, `npm run typecheck`, `npm test` (99 tests across 19 files), Playwright E2E (2 Chromium tests) and `npm run build` passed. Docker-compatible database reset, pgTAP/RLS execution and generated database types remain deferred because the local Supabase runtime is unavailable; hosted databases remain unchanged. Do not apply migrations to hosted DEVELOPMENT for this feature.

## Feature 13: Notification delivery

**Status:** implementation complete on `feature/13-notifications`. Database verification is deferred because the local Supabase runtime is unavailable. Hosted databases remain unchanged.

- Added a recipient-scoped in-app notification inbox with unread count, Realtime insert updates, list endpoint and read endpoint. Notification times display in the notification department's time zone.
- Reused `notify()` for all SRS 4.9 events. Those event types queue email automatically; Resend sends event-only templates that do not include notification payloads, marks or CGPA. Delivery claims are atomic, retries are bounded with exponential backoff and provider `Retry-After`, sends use a stable idempotency key, and request pacing follows Resend's response rate limit.
- Added idempotent three-day and one-day reminders for task, group formation and preference deadlines, and Chairmen's portal retention dates (D17). A unique dedupe key prevents duplicates when Cron repeats.
- Added secret-protected delivery and reminder jobs. Supabase Cron schedules both every minute and scan retries every five minutes; setup and Vault secret steps are in `supabase/README.md` and `supabase/cron/frequent-jobs.sql`.
- Added unit tests for all 19 SRS event types, safe email content, retry timing, stable idempotency keys and reminder duplicate keys. Added pgTAP coverage for email queue claims and duplicate inserts.
- Commits: `36e7c56` inbox; `b4e0d9b` Resend queue; `5035a7a` reminders; `aedc628` Supabase Cron; `1a92881` notification tests; `312d048` shared idempotency key helper; `78b8976` rate-limit pacing.
- Verification: `npm run lint`, `npm run typecheck`, `npm test` (94 tests across 18 files), Playwright E2E (2 tests) and `npm run build` passed. `SUPABASE_TELEMETRY_DISABLED=1 npm run db:reset` failed with `LocalDbRunningError`; `npm run test:rls` failed to connect to `127.0.0.1:54322` (`ECONNREFUSED`). Docker-compatible database reset, pgTAP/RLS execution and generated database types are deferred. Do not apply migrations to hosted DEVELOPMENT until the full database verification phase passes.

## Feature 12: Evaluation and marks

**Status:** implemented and pushed to `origin/feature/12-evaluation`; merged locally into `main`. The local main merge has not been pushed to `origin/main`. Database verification is deferred.

- Added RLS-protected evaluator assignments, per-evaluator draft evaluations and per-student published results. Students cannot read raw evaluator marks and can read only their own published result. Teachers can read marks only for criteria they were appointed to evaluate; Chairmen can review the portal.
- Added per-group, per-criterion evaluator appointments after allocation publication. Appointments follow the portal's evaluator mode, use portal enrollment independently of allocation availability, are audited transactionally, and notify assigned evaluators and group members.
- Added individual and shared marking. Server transactions enforce appointed-teacher permissions, rubric mark limits, group membership, publication state and reason-required amendments. Mark changes are audited; amended exact totals are recalculated and affected Students are notified.
- Added exact numeric evaluator averages and totals out of 100. Publication is blocked while any configured evaluator/member mark is missing; successful publication stores each Student's result and moves the group to Completed. Students see their own published results in the group workspace. Values remain unrounded in storage and use half-up, two-decimal formatting in the UI (D16); letter grades are not produced.
- Fixed EVL-05 policy resolution in migrations 022 and 024: `evaluations.status` is now qualified inside the nested `academic_sessions` policy query, so PostgreSQL does not resolve it as `academic_sessions.status` (`session_status`). The table check constraint remains unqualified, where it correctly references the table's own status column.
- Added API inventory and D16. `.env.example` documents that evaluation notices use the existing queue; no new secrets or external services are required.
- Commits: `65cf57f` database/RLS; `4409f54` appointments; `7eceb3b` draft marking; `e7ea6db` exact averages/totals and publication; `5761ffa` transactional mark writes and amendments; `9d9b4ff` tests; `ebc5293` enrollment-based evaluator eligibility; `8226a8e` qualified status references in 022/024 policies.
- Verification: `npm run lint`, `npm run typecheck`, `npm test` (49 tests across 14 files), `PLAYWRIGHT_PORT=3100 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm run test:e2e` (2 tests), and `npm run build` passed. `SUPABASE_TELEMETRY_DISABLED=1 npm run db:reset` failed with `LocalDbRunningError`; `SUPABASE_TELEMETRY_DISABLED=1 npm run test:rls` failed to connect to `127.0.0.1:54322` (`ECONNREFUSED`). Docker is not installed, so pgTAP/RLS execution and `npm run db:types:local` are deferred. Hosted databases are unchanged. Run the complete local database verification phase once Docker is available, before applying migrations to hosted DEVELOPMENT.

## Feature 11: Submissions and review

**Status:** implemented and pushed to `origin/feature/11-submissions`; merged locally into `main` at `7ea4b71`. The local main merge has not been pushed to `origin/main`.

- Added immutable submission versions, server-time late flag, optional demo link, feedback review and group/supervisor scoped RLS. Approval updates the existing task status so approved-task progress uses the established Feature 10 calculation; requesting revision reopens an approved task.
- Added transactional submission/review RPCs, APIs, student upload/version-history UI and safe download checks. Uploads reuse Feature 04 private signed URLs, byte validation and ClamAV scan gate. TSK-04 cancellation behavior now follows the submissions-backed task flag.
- Added student version history/upload UI and Teacher review controls. API inventory entries are recorded. `.env.example` requires no new settings; `docs/DECISIONS.md` requires no new decisions.
- Verification: lint, typecheck, unit tests (44 across 12 files), Playwright e2e (2 Chromium tests), and production build passed. The `015_submissions_rls.test.sql` test is committed but pgTAP execution, database reset and generated types are deferred until Docker-compatible Supabase is available; hosted databases remain unchanged.
- Local `main` was synced with `origin/main` after the merge, and `npm run build` passed on the merged main tree.

## Feature 10: Thesis workflow and tasks

**Status:** implemented and pushed to `origin/feature/10-tasks`; merged locally into `main` at `dc4fd76`. The local `main` merge has not been pushed to `origin/main`.

### Implemented

- Added task and attachment tables with RLS, ordered group stages, approved-task progress, a serialized 100% active-weight cap, and a database stage advancement gate.
- Added task list/create/edit/delete/cancel APIs. All task management and stage changes check the group's current published supervisor; group members can read tasks and progress.
- Added Teacher dashboard controls for task CRUD, file attachment, progress review and stage advancement. Deadlines use the department time zone in the form and are stored in UTC.
- Task changes are audited, new tasks notify all group members, and attachments use the existing private upload plus ClamAV pipeline with clean-file download checks.
- Added unit and pgTAP coverage for permissions, approved-only progress, 100% weights, stage order and stage gates. `.env.example` needs no change.

### Verification

- `npm run lint` — passed with no warnings.
- `npm run typecheck` — passed.
- `npm test` — passed (42 tests across 12 files).
- `PLAYWRIGHT_PORT=3100 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm run test:e2e` — passed (2 Chromium tests).
- `npm run build` — passed using Next.js webpack mode.
- `SUPABASE_TELEMETRY_DISABLED=1 npm run db:reset` — deferred after the CLI reported `LocalDbRunningError` while inspecting `127.0.0.1:54322`. `npm run test:rls` and `npm run db:types:local` were not run because the local Supabase database is unavailable. No hosted database was changed; generated database types remain deferred.

## Feature 09: Allocation workflow

**Status:** implemented and pushed to `origin/feature/09-allocation-publish`, and merged locally into `main` at `fc97559`. The local `main` merge has not been pushed to `origin/main`.

### Implemented

- Added RLS-protected `allocation_runs` and `allocations`. Draft run snapshots are Chairman-only; Students and Teachers can read assignment rows only after publication. Authenticated writes are denied.
- Reused the Feature 08 allocator through a frozen portal snapshot, preserving its ranking and assignment behavior. Eligible groups with any unverified CGPA block the run and return member names. Capacity shortage and unallocated-group warnings are sent to Chairmen.
- Added portal-locked draft creation, draft review/discard, reasoned overrides with capacity rechecks, and transactional publication. Concurrent live runs are prevented; publication updates the run and group states atomically, with capacity rechecked against portal allocation rows.
- Published ranking changes are blocked in the database. Runs, failures, overrides and publication are audited. Completion, failure, shortage, unallocated-group and post-publication assignment notifications are wired.
- Added Chairman run/review controls and supervisor/reason views for Students and assigned Teachers. No new environment variables were needed; `.env.example` is unchanged.
- Added pgTAP coverage for concurrent live-run rejection, draft visibility, capacity rechecks, ranking lock, forced mid-publication rollback, published visibility and override reason persistence.

### Verification

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm test` — passed (38 tests across 11 files).
- `PLAYWRIGHT_PORT=3100 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm run test:e2e` — passed (2 Chromium tests); local server binding required execution with permission outside the sandbox.
- `npm run build` — passed using Next.js webpack mode.
- `npm run db:reset` — deferred: the Supabase CLI reached `127.0.0.1:54322` but the local database service could not be inspected (`LocalDbRunningError`). Therefore the new migrations and pgTAP/RLS tests have not run, and database types have not been generated. No hosted database was changed.
- Before production release, run `npm run db:reset`, `npm run test:rls` and `npm run db:types:local` in a Docker-compatible Supabase runtime; fix any migration/test issues and generate the committed database types before applying migrations to hosted DEVELOPMENT.

## Feature 08: Allocation algorithm

**Status:** verified, pushed to `origin/feature/08-allocation-engine`, and merged into `main` at `d198492` (included in `origin/main` at `a13c4a5`).

### Implemented

- Added a pure TypeScript allocation engine in `src/lib/allocation/`. It accepts a frozen portal snapshot and performs no database access, clock reads or random operations.
- Group order follows the portal ranking method, the other CGPA measure, earlier final preference submission and group ID. CGPA averages are compared as exact decimal rationals. Groups without preferences are ordered last and skip the submission-time tie-breaker.
- Assignments use ranked available preferences first, then fallback by load ratio, matching research tags and teacher ID. The engine only adds assignments while portal capacity remains, excludes zero-capacity teachers from fallback, reports shortages, and returns teacherless allocation results for groups without any remaining capacity.
- Any unverified CGPA member blocks the run and is returned by name. A blocked result contains no partial allocations.
- Added acceptance tests for AT-01 to AT-04, AT-11 and AT-13, deterministic shuffled input, unverified CGPA blocking, no-preference and zero-capacity cases, and a 1,000 group × 100 teacher performance case.
- No database schema, endpoint, environment variable or UI was added.

### Verification

- `npm test -- src/lib/allocation/engine.test.ts` — passed (10 tests); the 1,000 × 100 case completed within the 2-second limit (about 25 ms in the initial run).
- `npm run lint` — passed.
- `npm run typecheck` — passed after using the `BigInt` constructor to remain compatible with the repository's ES2017 TypeScript target.
- `npm test` — passed (35 tests across 10 files).
- `PLAYWRIGHT_PORT=3100 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm run test:e2e` — passed (2 Chromium tests); the sandbox blocked localhost binding, so it ran with permission outside the sandbox.
- `npm run build` — passed using Next.js webpack mode.
- Database checks are not applicable to this pure-function feature; hosted databases remain unchanged.

## Feature 07: Preferences

**Status:** verified, pushed to `origin/feature/07-preferences`, and merged into `main` at `f4909c4`.

### Implemented

- Added `preferences` with unique teacher-per-group and rank-per-group constraints, authenticated read-only RLS, and a database transaction callable only by the server role. Direct authenticated writes are denied.
- Preference submission checks the open portal, confirmed group, available enrolled teachers, effective minimum count (D9), duplicate IDs and database server-time deadline. It atomically replaces the full list, records the final submission instant in UTC on `groups.preference_submitted_at`, and moves the group to Active.
- Added `GET`/`PUT /api/groups/:id/preferences`, shared Zod validation, audit entries and in-app notifications to every group member after first submission or edit.
- Added the Student ranking screen with accessible move-up/down and remove controls, teacher names/designations/email, research areas, per-portal capacity, minimum count and department-time-zone deadlines/submission time.
- `.env.example` has no changes because this feature needs no additional configuration.

### Verification

- `npm run lint` — passed.
- `npm run typecheck` — passed after the production build generated `.next` route types. An overlapping initial run raced with the build and reported missing generated types; the standalone rerun passed.
- `npm test` — passed (25 tests across 9 files), including duplicate-ID schema validation.
- `PLAYWRIGHT_PORT=3100 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm run test:e2e` — passed (2 Chromium tests); local server binding required execution outside the sandbox.
- `npm run build` — passed using Next.js webpack mode.
- `npm run db:reset` — deferred: Docker is not installed and the local Supabase database service is unavailable. The SQL test suite includes duplicate teacher/rank, minimum count, D9 effective minimum, late submission, Active state, read access and direct-write denial assertions, but pgTAP and generated types have not run.
- Hosted databases remain unchanged. Run `npm run db:reset`, `npm run test:rls` and `npm run db:types:local` after a Docker-compatible Supabase runtime is available, before applying hosted migrations.

## Feature 06: Groups

**Status:** implemented on `feature/06-groups`, pushed to `origin/feature/06-groups`, and merged locally into `main` at `bd63434`.

### Implemented

- Added `groups`, `group_members` and `invitations`, group/invitation states, RLS read policies, and server-only database write functions.
- Enforced maximum group size in a database trigger that locks the portal during membership additions. A unique `(session_id, student_user_id)` constraint prevents a Student from joining two groups in one portal.
- Added Student group creation, draft editing/deletion, invitation creation, accept/reject/cancel, expiry, membership confirmation and leaving. Accepting an invitation is atomic and cancels the Student's other pending invitations in that portal.
- Maximum group size 1 supports a confirming group of one and disables invitations in the interface, API and database.
- Added Chairman group membership controls. Each change requires a reason, writes an audit entry and notifies affected Students while retaining the database size and uniqueness limits.
- Added pgTAP assertions for invitation winner/loser behavior, uniqueness, individual groups, full-group limits, Chairman changes and RLS. Updated API and decision documentation. No new environment variables were needed, so `.env.example` is unchanged.

### Verification

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm test` — passed (24 tests across 9 files).
- `PLAYWRIGHT_PORT=3100 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm run test:e2e` — passed (2 Chromium tests). Local server binding required permission outside the sandbox.
- `npm run build` — passed using Next.js webpack mode.
- Database reset, pgTAP/RLS execution and generated database types are deferred because a Docker-compatible runtime is unavailable. The initial `npm run db:reset` attempt was also blocked when the CLI could not write its telemetry file outside the workspace. No hosted database was changed.

### Deferred database verification

- Add a Docker-compatible Supabase runtime, then run `npm run db:reset`, `npm run test:rls` and `npm run db:types:local`; fix SQL issues before production release.

## Feature 05: Thesis portals

**Status:** verified, pushed to `origin/feature/05-portals`, and merged locally into `main` at `aba9771`.

### Implemented

- Added `academic_sessions`, `teacher_sessions`, `session_members` and hashed `session_join_codes`, with RLS read policies and server-only writes.
- Added Chairman portal creation/rules API and setup form with requested defaults, ranking and marking choices, a 100-mark rubric, per-criterion evaluator mode, deadlines and retention date.
- Added Chairman portal controls to open a portal, issue/revoke one-time invite links and codes, and enroll department teachers with capacity/availability. Teachers can update only their own enrolled session capacity and availability.
- Added expiring join code/link creation and revocation. Joining checks server time, code hash, portal state and roster department/batch. Matching imported records join directly; unmatched Students enter Chairman review.
- Added join-request review API/UI, member-facing rule view, audit entries and rule-change notifications.
- Added schema, join-code and database RLS tests. Database reset and generated types await Docker-compatible Supabase.

### Verification

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm test` — passed (21 tests across 8 files).
- `PLAYWRIGHT_PORT=3100 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm run test:e2e` — passed (2 Chromium tests).
- `npm run build` — passed using Next.js webpack mode.
- `npm run db:reset`, `npm run test:rls` (including new portal RLS assertions), and `npm run db:types:local` — deferred because Docker is not installed. No hosted database was changed.
- Local `main` is 25 commits ahead of `origin/main`, including 15 pre-existing unpushed commits; the Feature 05 merge commit has not been pushed to `main`.
- `.env.example` needs no new secret; join links use existing `NEXT_PUBLIC_APP_URL`.

## Feature 04: Profiles and shared upload pipeline

**Status:** implementation committed and pushed on `feature/04-profiles`. Per the updated workflow, database reset, RLS verification and generated database types are deferred until Docker is added after feature implementation; these checks do not block feature merges. Hosted DEVELOPMENT remains unchanged.

### Implemented

- Added RLS-protected `student_records`, `teacher_profiles`, department tags and student/teacher tag links. Student ID and registration number are database-unique. CSV roster imports can precede signup and link by email. Authenticated users cannot write official records or profile photo paths.
- Added private `thesis-private` storage, shared upload metadata and validation, short-lived signed URLs, byte signature checks, a 10 MB limit and a clean-scan download gate.
- Added a real ClamAV INSTREAM client and secret-protected retry route. Without a working scanner, files remain blocked. Local/server run instructions, Docker example and Supabase Cron setup are in `supabase/README.md`.
- Added Student and Teacher profile pages/APIs with profile photos and department tag selection. Added Chairman CSV import and individual CGPA verification APIs; CSV is validated before records are written and CGPA changes are audited.
- Added unit and pgTAP coverage for unique IDs, direct CGPA/photo write denial and blocked unscanned states.

### Verification

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm test` — passed (17 tests across 7 files).
- `PLAYWRIGHT_PORT=3100 PLAYWRIGHT_BASE_URL=http://127.0.0.1:3100 npm run test:e2e` — passed (2 Chromium tests). The default port 3000 is occupied by an unrelated existing server; an initial run reused it and failed against that server.
- `npm run build` — passed with Next.js webpack mode.
- `npm run db:reset`, `npm run test:rls`, and `npm run db:types:local` — deferred until Docker is added after feature implementation, per the updated workflow. No database types were hand-written.
- Hosted DEVELOPMENT has not been changed. No Supabase project is linked in this checkout.

### Next steps

1. After feature implementation is complete and Docker is added, run `npm run db:reset`, `npm run test:rls`, and `npm run db:types:local`; fix SQL/RLS issues found.
2. Link hosted DEVELOPMENT and apply migrations only after those local database checks pass.
3. Set `CLAMAV_HOST`, `CLAMAV_PORT` and `CRON_SECRET` in deployment, ensure a private ClamAV service is reachable, and configure Supabase Cron before real uploads.

## Feature 01: Repository and project setup

**Status:** merged into `main` at `eca9b0b`.

### Completed

- Established the repository baseline and `feature/01-project-setup` branch.
- Scaffolded Next.js 16 App Router, React 19, TypeScript, Tailwind CSS 4 and shared Radix UI components.
- Added ESLint, TypeScript checking, Vitest and Playwright configuration.
- Added local Supabase CLI configuration, browser/server client helpers and a database type generation script.
- Added CI jobs for lint, type checking, unit tests, production build and Playwright smoke test.
- Added the initial API conventions, environment template and project decisions.

### Local verification

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm test` — passed (1 unit test).
- `npm run test:e2e` — passed (1 Chromium smoke test).
- `npm run build` — passed using Next.js webpack mode. Turbopack mode could not bind its local CSS worker port in this environment.
- `npm ci` — passed from the committed lockfile. npm reports peer-range warnings for Next's bundled ESLint plugins with ESLint 10; lint passed.
- `npm run db:reset` — was blocked because the local Supabase database service was unavailable. Feature 02 adds migrations and RLS tests.

### Next steps

1. In Vercel, import the existing GitHub repository, set `main` as Production Branch, and add the DEVELOPMENT Supabase URL, publishable key and secret key to both Production and Preview environments.

Database reset and RLS tests await migrations from later features and a local Docker-compatible runtime.

## Feature 03: Authentication and accounts

**Status:** merged into `main` at `e254563` with a merge commit. PR, CI and Vercel preview checks are optional under the updated workflow.

### Implemented

- Email/password registration and login, email verification callback, logout, password reset, Google OAuth, and Supabase session refresh in Next.js 16 `src/proxy.ts`.
- Self-registration assigns Student on the server. Role-specific server layouts protect Student, Teacher, Chairman and Super Admin routes.
- Super Admin department creation/listing and Chairman invitations; Chairman teacher invitations; user listing, role assignment/removal and account deactivation/reactivation.
- Successful logins, role changes, account status changes and department creation are audited. Auth routes use the shared rate limiter.
- Database RLS checks active accounts. Added migrations for Student accounts without a department and global auth audit events.
- Updated the existing Super Admin seed command to audit the initial role assignment.

### Verification

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm test` — passed (11 tests across 5 files).
- `npm run test:e2e` — passed (2 Chromium tests), using port 3100 because an unrelated pre-existing server occupies port 3000.
- `npm run build` — passed with Next.js webpack mode.
- `npm run db:reset` — blocked: Supabase CLI could not inspect the local stack; no local PostgreSQL/Docker runtime is available.
- `npm run test:rls` — blocked: connection refused at `127.0.0.1:54322` because the local Supabase database is not running.
- Hosted DEVELOPMENT has not been changed.

### Pending verification and delivery

- Run database reset and RLS tests when a Docker-compatible local Supabase runtime is available.
- Configure Google OAuth and production SMTP in Supabase Dashboard; steps are in `.env.example` and the feature handoff.
- Apply migrations to hosted DEVELOPMENT when the Supabase project is linked. No project ref is linked in this checkout, so hosted migrations remain pending.

## Feature 02: Database foundation and shared services

**Status:** merged into `main` at `69a6829` with a merge commit. RLS test harness fixes were committed afterward at `f815fa1` and `da3c7ef`.

### Implemented

- Added department, profile and role tables, role-aware RLS helpers and policies, including tests for department isolation and server-only role/department writes.
- Added append-only audit logs, a server-only `audit()` helper and department-scoped audit reads.
- Added recipient-scoped notifications, server-only `notify()`, and email queue state.
- Added shared API authentication/role guards, CSRF Origin checks, Zod JSON parsing, response errors and pagination helpers.
- Added HMAC-keyed database rate limits per client IP and optional user ID, plus a Next.js 16 `proxy.ts` CSP nonce and security headers.
- Added a reusable multi-role pgTAP harness and first Super Admin invitation/role command.

### Verification

- `npm run lint` — passed.
- `npm run typecheck` — passed.
- `npm test` — passed (8 tests).
- `npm run test:e2e` — passed (1 Chromium test).
- `npm run build` — passed using Next.js webpack mode.
- Local `npm run db:reset` and `npm run test:rls` remain unavailable because Docker is not installed.
- GitHub Actions CI run [#5](https://github.com/AbdullahRFA/ThesisHub/actions/runs/48993202524) passed validation, E2E and database jobs. The database job reset all migrations, passed 41 pgTAP assertions across 6 test files and generated TypeScript types.
- Merged-main lint, typecheck, unit tests, E2E and production build passed. No hosted database was changed.

### Next steps

1. Link the Supabase CLI to the hosted DEVELOPMENT project and apply the pending migrations. No project ref is linked in this checkout, so no hosted database has been changed.
2. Before using rate-limited endpoints or the seed command, fill `RATE_LIMIT_HMAC_SECRET` and `SUPABASE_SUPER_ADMIN_EMAIL` in local/deployment environment settings. `NEXT_PUBLIC_APP_URL` is set to localhost for local development and should use the canonical origin in deployment.
