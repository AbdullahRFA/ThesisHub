# Feature 16 quality and UI audit

## Route and interface review

All authenticated routes share the same responsive workspace shell, typography, surface, focus, hover and motion tokens. Public account routes use the same form controls and reduced-motion settings. The current UI is light-only; no dark-mode switch exists.

| Route | Review and shared UI changes |
| --- | --- |
| `/` | Responsive public entry, consistent primary/secondary actions, reduced-motion page arrival. |
| `/auth/login` | Labelled controls, visible focus, recoverable network failure, responsive card. |
| `/auth/register` | Same form system; role is shown as Student and cannot be selected. |
| `/auth/forgot-password` | Same form system and mobile width check. |
| `/auth/reset-password` | Same form system; route requires a valid recovery session. |
| `/auth/check-email` | Public confirmation state; checked for client exceptions. |
| `/auth/callback` | Server callback exchanges the provider code. Google start/navigation are covered by mocked-provider E2E tests in `e2e/google-auth.spec.ts`; the configured local Supabase endpoint was also confirmed to return a redirect to `accounts.google.com`. |
| `/student` | Shared workspace shell and responsive group/status cards, deadlines, supervisor, progress and published marks. |
| `/student/join` | Shared shell and form-control/focus tokens. |
| `/student/profile` | Shared shell and form-control/focus tokens. |
| `/student/portals/[id]` | Shared shell and portal rules/member states. |
| `/student/portals/[id]/group` | Shared shell for group, preferences, tasks, submissions, evaluation and marks. |
| `/teacher` | Shared shell and responsive summary metrics, group workspaces and marking appointments. |
| `/teacher/profile` | Shared shell and form-control/focus tokens. |
| `/chairman` | Shared shell and responsive department metrics, portal summaries, workload and reports. |
| `/chairman/portals/new` | Shared shell and consistent setup-form controls. |
| `/chairman/portals/[id]` | Shared shell for portal controls, allocation, reports and retention. |
| `/chairman/portals/[id]/members` | Shared shell for membership review and teacher enrolment. |
| `/chairman/students` | Shared shell for student records and CGPA verification. |
| `/chairman/students/import` | Shared shell for CSV import and validation feedback. |
| `/chairman/users` | Shared shell for department account management. |
| `/chairman/audit` | Shared shell for the filtered audit viewer. |
| `/admin` | Shared shell for system administration. |
| `/admin/users` | Shared shell for user and department management. |
| `/admin/audit` | Shared shell for global audit review. |

The shared theme lives in `src/app/globals.css`; `RoleDashboard` supplies the labelled workspace landmark, skip link and responsive header. Motion uses short transform/opacity transitions and is disabled for users who request reduced motion.

## Requirement and test traceability

| Requirement IDs | Implementation reference | Verification and current status |
| --- | --- | --- |
| AUTH-01–05 | `src/components/auth/auth-form.tsx`, `src/app/api/auth/*`, `src/lib/auth/*` | Auth unit tests and public-flow E2E. OAuth, mail delivery and real account lifecycle require configured Supabase/provider credentials. |
| SES-01–05 | `src/components/portals/*`, `src/app/api/sessions/*`, `supabase/migrations/` | Portal schema/API tests and RLS SQL tests. Database execution is deferred without Docker. |
| PRO-01–05 | `src/components/profiles/*`, `/api/students/*`, `/api/teachers/me` | Profile/CSV unit tests; database/RLS execution deferred. |
| GRP-01–05 | `src/components/groups/*`, `/api/groups/*`, `/api/invitations/*` | Group schema and transaction tests, plus pgTAP coverage; pgTAP execution deferred. |
| PRE-01–03 | `src/components/groups/preferences-workspace.tsx`, `/api/groups/:id/preferences`, `src/lib/groups/*` | Preference validation/unit tests and pgTAP deadline/state tests; pgTAP execution deferred. |
| ALC-01–07; BR-04–05, BR-09–12, BR-15 | `src/lib/allocation/*`, `/api/allocations/runs/*`, migrations | AT-01–04, AT-11 and AT-13 are covered by allocation-engine tests; transactional RLS tests are committed but not run here. |
| BR-03, BR-06–08, BR-13–14 | `src/lib/groups/*`, `src/components/groups/*`, migrations | Unit/schema tests and committed pgTAP coverage; pgTAP execution deferred. |
| WF-01; TSK-01–04 | `src/components/tasks/*`, `/api/tasks/*`, `src/lib/tasks/*`, migrations | Task progress/schema tests and committed stage/weight/RLS tests; pgTAP execution deferred. |
| SUB-01–08 | `src/components/tasks/student-submissions.tsx`, `/api/submissions/*`, `src/lib/files/*` | Upload-pipeline/submission unit tests; live Supabase Storage and ClamAV journey requires configured services. |
| EVL-01–06 | `src/components/evaluations/*`, `/api/evaluations/*`, migrations | Evaluation formatting/schema tests and committed RLS tests; pgTAP execution deferred. |
| NOT-01–03 | `src/components/notifications/*`, `src/lib/notifications/*`, `/api/jobs/*` | Notification, reminder and retry unit tests; provider delivery requires configured Resend and Supabase Cron. |
| DSH-01–03; RPT-01 | `src/app/{student,teacher,chairman}/page.tsx`, `src/lib/reports/*` | Report aggregation, role-scope, CSV/PDF unit tests; authenticated UI data requires a seeded Supabase environment. |
| AUD-01–03; RET-01–03 | `src/components/audit/*`, `src/components/retention/*`, `/api/audit-logs`, `/api/sessions/:id/data` | Audit/reminder/export unit coverage and committed retention/RLS tests; pgTAP execution deferred. |
| AT-01–04, AT-11, AT-13 | `src/lib/allocation/engine.test.ts` | Allocation rules and capacity cases covered by deterministic engine tests. |
| AT-05, AT-14 | `src/lib/groups/*.test.ts`, `src/lib/allocation/*.test.ts` | Deadline and one-person group logic covered by unit/schema tests; live database policy checks deferred. |
| AT-06–10, AT-12 | API authorization, file pipeline, invitations, evaluation and join-code modules | Unit/security tests exist and database tests are committed; no authenticated browser journey was possible without a local database and seeded users. |
| NFR-01–02 | API/auth routes and Supabase deployment configuration | Not load-tested: Docker/Supabase and a non-production target are unavailable. Do not infer latency from unit tests. |
| NFR-03–04 | `src/lib/allocation/engine.test.ts` | 1,000 × 100 allocation performance/correctness case is in the unit suite; this does not measure HTTP or database load. |
| NFR-05–06 | Hosting and Supabase plan configuration | Availability, backup cadence and restore time require owner plan selection and an operational restore exercise. |
| NFR-07–10, NFR-13 | `src/proxy.ts`, shared API authorization, private storage pipeline, RLS migrations | Static code and existing tests reviewed; database RLS execution and hosted configuration review remain open. |
| NFR-11 | Shared styles, semantic workspace landmarks, labelled forms, route E2E | Focus, mobile overflow, reduced motion and client console checks are covered on public routes. A full WCAG 2.2 AA audit with authenticated content and assistive technology remains outstanding. |
| NFR-12, NFR-14 | `playwright.config.ts`, `e2e/auth.spec.ts`, Vitest suite | Chromium only was run. Firefox, WebKit, authenticated workflows and database integration need a configured test environment. |

## Executed checks

- `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:e2e`, `npm run build` are the release checks. Run them serially to avoid concurrent mutation of `.next` and `test-results`.
- The current E2E suite exercises public signup navigation, unauthenticated access control across all role pages, mobile overflow, network-failure recovery and browser console exceptions.
- Browser suite: Chromium, 6 tests on the final development run and 5 tests on the built production run before the specs were split. The suite checks mobile/tablet/desktop public routes and zero browser console/page errors on public account screens. No authenticated test account or local Supabase database was available.
- Docker is not installed in this environment. `db:reset`, pgTAP/RLS execution and generated database types remain deferred; hosted databases must remain unchanged until those checks pass.
- Production deployment, plan selection, DNS/auth redirects, mail domain, ClamAV, Cron, seed account and live smoke tests were not run.
