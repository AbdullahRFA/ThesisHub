# Project progress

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

**Status:** implementation and application checks complete; `feature/03-auth` is pushed to origin. Database and PR workflows remain pending.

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
- Open the PR at `https://github.com/AbdullahRFA/ThesisHub/pull/new/feature/03-auth`. PR creation through the connected GitHub integration returned 403 (`Resource not accessible by integration`), and the `gh` CLI is not installed in this environment.
- After the PR exists, wait for CI and Vercel preview, merge with a merge commit, then apply migrations to hosted DEVELOPMENT.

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
