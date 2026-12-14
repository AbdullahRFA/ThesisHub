# Server API

Authentication endpoints use Supabase Auth through server-side route handlers. Supabase stores password hashes and manages access and refresh tokens. Signup always assigns the `student` role server-side; invitation routes assign `teacher` or `chairman`. Privileged routes validate JSON, check roles and department scope, and use the shared API error envelope: `{ "error": { "code": "...", "message": "...", "details": {} } }`.

This inventory records the SRS 7.2 endpoints and additional handlers implemented to date. `:id`, `:userId`, and `:type` are path parameters.

## Allocation engine

Feature 08 adds the pure server-side library `src/lib/allocation/engine.ts`. It accepts a frozen eligible-group and teacher-capacity snapshot and returns deterministic assignments, reasons, capacity shortage, or the names blocking a run because of unverified CGPA. It has no HTTP route yet; allocation run, override and publish endpoints remain separate application work.

## Shared server services

Route handlers should use the shared modules below rather than implementing a second authorization or response path:

- `requireUser(request)` validates the Supabase session, checks that the account is active, and applies same-origin CSRF checks to POST, PUT, PATCH and DELETE requests.
- `requireRole(roles, { departmentId, request })` applies the SRS role and department checks on the server. Database RLS independently enforces row access.
- `parseJson(request, schema)` validates request bodies with Zod. `parsePagination(searchParams)` caps page size at 100, and `paginatedResponse(data, pagination, total)` returns consistent metadata.
- `apiErrorResponse(error)` returns `{ "error": { "code": "...", "message": "...", "details": {} } }`; unexpected server errors do not expose internal messages. Rate-limit errors include `Retry-After`.
- `enforceRateLimit(request, { scope, maxRequests, windowSeconds, userId })` uses HMAC digests of the client IP and, when available, user ID. It requires `RATE_LIMIT_HMAC_SECRET` and writes through a server-only Supabase secret-key client.
- `audit(entry)` and `notify(input)` write through the server-only client. The SRS 4.9 events are inserted in-app immediately; those same events are queued for email. Repeating a reminder with the same dedupe key returns the existing notification.

The Next.js `src/proxy.ts` performs an early redirect to `/auth/login` for anonymous requests to `/student`, `/teacher`, `/chairman` and `/admin` pages. Page layouts still enforce roles, and every API route still performs its own server-side role and department checks; the proxy is not an authorization substitute.

In development only, the shared CSRF check treats `localhost`, `127.0.0.1` and `::1` as equivalent when both origins use HTTP and the same port. Deployed environments continue to require an exact configured application origin.

The schema provides department-scoped profile and role reads, append-only audit entries, recipient-only notification reads, and private rate-limit counters. Student official records are readable only by the student, Chairman or Super Admin; authenticated clients have no write privilege on them. The `GET /api/audit-logs` route must use the server role guard and remains constrained by database RLS for authenticated queries. The secret key bypasses RLS and must only be used after explicit server-side authorization.

| Area | Method and path | Purpose |
| --- | --- | --- |
| Authentication | `POST /api/auth/signup` | Register a Student account and send email verification |
| Authentication | `POST /api/auth/login` | Sign in with verified email and password; audit successful login |
| Authentication | `POST /api/auth/logout` | Sign out the current session |
| Authentication | `POST /api/auth/password-reset` | Send a password reset email |
| Authentication | `PATCH /api/auth/password-reset` | Set a new password from a valid recovery session |
| Authentication | `POST /api/auth/google` | Start Google OAuth |
| Authentication | `GET /auth/callback` | Exchange the provider/verification code for a session |
| Departments | `GET /api/departments` | List departments (Super Admin) |
| Departments | `POST /api/departments` | Create a department (Super Admin) |
| Users | `GET /api/users` | List users |
| Users | `POST /api/users/invite` | Invite a user |
| Users | `PATCH /api/users/:id` | Activate/deactivate an account or assign/remove a staff role |
| Student profiles | `GET /api/students/me` | Read own profile, official record and department tags |
| Student profiles | `PATCH /api/students/me` | Update own name and selected skill/research tags; CGPA is not accepted |
| Student records | `GET /api/students` | Chairman lists department records for individual verification; Super Admin supplies `departmentId` |
| Student records | `POST /api/students/import` | Validate every CSV row and import/verify records; matching records link by email when students register |
| Student records | `PATCH /api/students/:id/cgpa` | Chairman/Super Admin verifies or changes CGPA with a reason and audit entry |
| Teacher profiles | `GET /api/teachers/me` | Read own teacher profile and department research tags |
| Teacher profiles | `PATCH /api/teachers/me` | Update own designation, availability and research tags |
| Files | `POST /api/files/upload-url` | Request a signed URL for an allowed private file type and size |
| Files | `POST /api/files/:id/complete` | Verify stored bytes and queue the upload for malware scanning |
| Files | `GET /api/files/:id/download` | Return a 60-second signed URL only for clean, authorized files |
| Jobs | `POST /api/jobs/scan-files` | Secret-protected ClamAV scan/retry batch; requires `Authorization: Bearer $CRON_SECRET` |
| Jobs | `POST /api/jobs/deliver-notifications` | Claim and send a bounded batch of queued emails via Resend; retries transient failures with backoff |
| Jobs | `POST /api/jobs/reminders` | Create deduplicated three-day and one-day task, group and preference reminders, plus three-day, one-day and 14-day portal retention warnings |
| Portals | `GET /api/sessions` | List portals available to the current role; Super Admin supplies `departmentId` |
| Portals | `POST /api/sessions` | Chairman creates a portal in Setup with validated rules and rubric total |
| Portals | `GET, PUT /api/sessions/:id` | Read or update rules; post-Setup changes are audited and announced |
| Portal teachers | `GET, POST /api/sessions/:id/teachers` | Chairman lists or enrolls department teachers with per-session capacity and availability |
| Portal teachers | `PATCH /api/sessions/:id/teachers/me` | Enrolled teacher updates only their own session capacity and availability |
| Joining | `POST /api/sessions/:id/join-codes` | Create a random, one-time displayed link/code with expiry |
| Joining | `DELETE /api/join-codes/:id` | Revoke a code immediately |
| Joining | `POST /api/sessions/join` | Student joins by code; roster matches activate and other requests await Chairman review |
| Joining | `PATCH /api/sessions/:id/members/:userId` | Chairman approves, rejects or removes a portal member |
| Groups | `GET /api/groups?sessionId=:id` | List the current Student's groups and invitations, or all portal groups for its Chairman; returns eligible portal students |
| Groups | `POST /api/groups` | Create a group for the active Student portal member; body `{ sessionId, name? }` |
| Groups | `PUT /api/groups/:id` | Rename a draft group before group formation closes |
| Groups | `DELETE /api/groups/:id` | Creator deletes a draft group before group formation closes; pending invitees are notified |
| Groups | `POST /api/groups/:id/confirm` | Confirm membership; cancels remaining invitations to that group |
| Groups | `DELETE /api/groups/:id/members/me` | Leave before the preference deadline; an empty group is removed |
| Groups | `PATCH /api/groups/:id/members/:userId` | Chairman adds/removes a portal member; requires a reason and writes an audit entry and notifications |
| Invitations | `POST /api/groups/:id/invitations` | Invite an active portal Student; sends an in-app/email notification; disabled when maximum group size is 1 |
| Invitations | `PATCH /api/invitations/:id` | Invitee accepts/rejects, or group creator cancels a pending invitation; acceptance atomically cancels the invitee's other pending invitations in that portal |
| Preferences | `GET /api/groups/:id/preferences` | Read the group's ranked choices, available portal teachers' research areas and capacity, configured minimum, department time zone and last submission time; the Student screen applies D9 using the available teacher count |
| Preferences | `PUT /api/groups/:id/preferences` | Atomically replace ranked choices before the preference deadline; accepts `{ "teacherUserIds": ["<uuid>", ...] }`, records submission time in UTC, moves the group to Active, audits the change and notifies every group member |
| Allocation | `POST /api/allocations/runs` | Chairman starts a portal-local run; the endpoint snapshots eligible groups and teacher inputs, blocks on unverified CGPA, warns on capacity shortage, and stores a draft using the Feature 08 allocator |
| Allocation | `GET /api/allocations/runs?sessionId=:id` | Chairman lists a portal's allocation runs |
| Allocation | `GET /api/allocations/runs/:id` | Chairman reviews a run and draft results |
| Allocation | `DELETE /api/allocations/runs/:id` | Chairman discards a draft, freeing the portal to run again before publication |
| Allocation | `POST /api/allocations/runs/:id/override` | Chairman changes a draft or published assignment with a required reason and capacity recheck |
| Allocation | `POST /api/allocations/runs/:id/publish` | Chairman publishes a draft atomically after rechecking capacity |
| Tasks | `GET /api/tasks?groupId=:id` | List group tasks, approved-weight progress, weight completion and current stage for a group member or assigned supervisor; Teacher dashboard exposes task controls for assigned groups |
| Tasks | `POST /api/tasks` | Assigned supervisor creates a task; audits the change and notifies group members |
| Tasks | `PUT /api/tasks/:id` | Assigned supervisor edits task details while keeping active weights at or below 100% |
| Tasks | `DELETE /api/tasks/:id` | Assigned supervisor deletes a task with no submissions; with submissions, requires `{ "reason": "..." }` and cancels it |
| Tasks | `GET /api/tasks/:id/attachments` | List attachment IDs for a group member or assigned supervisor |
| Tasks | `POST /api/tasks/:id/attachments` | Associate completed task-attachment uploads `{ "fileIds": ["<uuid>"] }` with a task |
| Workflow | `POST /api/groups/:id/stage` | Assigned supervisor advances one ordered stage when current-stage tasks are approved and active weights total 100% |
| Submissions | `GET /api/submissions?taskId=:id` | List immutable versions for a group member or assigned supervisor |
| Submissions | `POST /api/submissions` | Attach a completed private upload to a task as the next version; server time sets the late flag |
| Submissions | `PATCH /api/submissions/:id/review` | Assigned supervisor approves or requests revision with feedback |
| Files | `POST /api/files/upload-url` | Existing shared pipeline accepts `purpose: submission`; PDF, DOCX, PPTX and ZIP are limited to 10 MB |
| Files | `GET /api/files/:id/download` | Submission downloads require group membership or assigned supervisor and a clean ClamAV status |
| Submissions | `POST /api/submissions/upload-url` | Request a private upload URL |
| Submissions | `POST /api/submissions` | Record a submission version |
| Submissions | `PATCH /api/submissions/:id/review` | Approve or request revisions |
| Evaluations | `PUT /api/sessions/:id/evaluators` | Chairman appoints enrolled portal teachers by published group and rubric criterion; appointment changes are audited and notify evaluators and group members |
| Evaluations | `GET /api/evaluations?groupId=:id` | Chairman reads the group workflow, appointed evaluators read their own marks, and a Student reads only their own published final result |
| Evaluations | `PUT /api/evaluations` | An appointed Teacher creates or updates a draft mark; a published mark requires a reason and is amended with audit, result recalculation, and student notification |
| Evaluations | `POST /api/evaluations/publish` | Chairman publishes a group's marks when every rubric criterion and required evaluator/member mark exists; calculates averages and a total out of 100, then moves the group to Completed |
| Retention | `POST /api/sessions/:id/export` | Chairman downloads a JSON bundle containing allocation, workload and published marks CSVs; export is audited |
| Retention | `DELETE /api/sessions/:id/data` | Chairman confirms with `{ "confirmation": "DELETE <portal name>" }`; deletes portal files in resumable batches then removes thesis records; repeat the same request to resume |
| Notifications | `GET /api/notifications` | List up to 100 of the recipient's newest notifications and return unread count; default page size 20 |
| Notifications | `PATCH /api/notifications/:id` | Mark the recipient's notification as read |
| Reports | `GET /api/reports/allocation?format=csv\|pdf[&sessionId=:id]` | Chairman exports one row per portal group with state, supervisor and approved task progress; optional portal is department-scoped |
| Reports | `GET /api/reports/workload?format=csv\|pdf[&sessionId=:id]` | Chairman exports per-portal Teacher allocation load, capacity and utilization |
| Reports | `GET /api/reports/marks?format=csv\|pdf[&sessionId=:id]` | Chairman exports published Student totals only; draft evaluator marks are excluded |
| Audit | `GET /api/audit-logs?page=:n&pageSize=:n&action=:text&recordType=:text&actorId=:uuid&from=:iso&to=:iso[&departmentId=:uuid]` | Chairman reads own-department entries at `/chairman/audit`; Super Admin reads all or filters by department at `/admin/audit`; results are paginated and read-only |

The assistant endpoint is excluded from the first release (SRS 4.11 and 11).

All uploads use private `thesis-private` storage. The upload route validates purpose, declared MIME type and size; completion checks stored bytes before marking a file `pending_scan`. Scanner state is persisted in `upload_files`. The download route refuses every state except `clean`; scanner configuration failures remain blocked. See [supabase/README.md](../supabase/README.md) for ClamAV and Supabase Cron setup.

Notifications are recipient-scoped under RLS and streamed from Supabase Realtime. The inbox refreshes the unread count and latest notices after each insert; `PATCH /api/notifications/:id` can only mark the authenticated recipient's row read. `notify()` queues every SRS 4.9 event for email. Resend templates include only event copy and the app link, so marks and CGPA are never sent. Delivery uses a database claim function, an eight-attempt limit, exponential backoff, and a stable Resend idempotency key. Three-day and one-day reminders cover task, group formation and preference deadlines; Chairmen receive the same two reminders before portal retention dates (D17). Reminder rows carry a unique dedupe key so scheduled retries do not create duplicates. Configure `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `NEXT_PUBLIC_APP_URL` and `CRON_SECRET`, then schedule frequent routes with Supabase Cron as described in `supabase/README.md`.

Auth routes use the shared database-backed rate limiter keyed with `RATE_LIMIT_HMAC_SECRET`. The Next.js 16 `src/proxy.ts` refreshes Supabase sessions and preserves response cookies. Role-specific layouts recheck the current user and active profile on the server. Database RLS helpers also reject deactivated accounts.

Preference writes use the server-only `submit_group_preferences` database function. It locks the portal and group, checks `preference_deadline` against database server time, rejects duplicate or unavailable teachers, enforces the effective minimum (`min(portal minimum, currently available portal teachers)`), replaces the full ranked list, records `groups.preference_submitted_at` in UTC, and moves the group to Active in one transaction. Authenticated clients can read their group's choices but cannot write preference rows directly. The submission instant is the final-preference tie-breaker for allocation; screens format it in the department time zone.

Dashboards and exports share the server-side department report aggregation. Group totals count all portal groups; allocated totals count groups with a published non-null supervisor; unallocated is the remainder. Load counts published assignments against each portal's enrolled Teacher capacity, and progress reuses the approved-task calculation. Reports require a Chairman role and validate optional portal scope against that Chairman's department. CSV cells are quoted and formula-leading text is neutralized; PDF exports paginate all rows. Students receive only their own published marks, while Chairman marks exports include published results and omit evaluator drafts.

Allocation runs use the shared Feature 08 `allocateSupervisors` function. The server snapshots confirmed groups, verified CGPA, preferences, portal teachers, research tags, per-portal capacity and load calculated from published allocations. A database transaction locks the portal, group member records and teacher capacity rows, rejects stale or unverified inputs, and writes the draft. Draft snapshots are readable only by department Chairmen; allocation rows are visible to Students and Teachers only after publication. A unique live-run index and portal lock serialize concurrent runs. Drafts can be discarded and retried before publication. Overrides require a reason and recheck capacity. Publication locks the portal and selected teachers, rechecks capacity, changes the run to Published and marks allocated groups Assigned in one transaction. Unallocated groups keep their current state. A forced database exception after those writes is covered by the RLS transaction test and rolls both changes back. After publication, no new run is accepted; overrides remain available with audit entries and notifications. The published ranking method is immutable.

Allocation run, failure, override and publication events are audited. Chairmen receive completion/failure, capacity shortage and unallocated-group notifications. Students and Teachers receive assignment notifications only after publication (or a published override). Students see their group's supervisor and assignment reason in the portal; assigned Teachers see their groups and reasons in the dashboard.

Evaluation appointments are allowed only after a group has a published supervisor allocation. Portal evaluator modes determine whether the supervisor, other enrolled Teachers, or both may be appointed; allocation availability does not limit who may evaluate. Mark writes run through a server-only transaction that checks the appointed Teacher, rubric maximum, marking mode and group membership. Drafts and evaluator component marks are not visible to Students. Publication requires all configured marks, stores each Student's criterion averages and total without rounding, changes the group's state to Completed, audits the publication, and notifies group members and evaluators. Students can read only their own published `evaluation_results`; a shared-mark portal stores the same result for each group member. Published mark edits require a reason, retain the old/new mark in the audit log, update exact aggregates, and notify affected Students. The UI rounds half up to two decimal places for display; no letter-grade scale is used (D16).
