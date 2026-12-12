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

## Feature 02: Database foundation and shared services

**Status:** merged into `main` at `69a6829` with a merge commit. The database-backed RLS suite still needs execution in a Docker-compatible Supabase runtime.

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
- `npm run db:reset` — blocked because the local stack is unavailable (`failed to inspect service`); Docker is not installed.
- `npm run test:rls` — blocked because Postgres is not listening on local port 54322 (`ECONNREFUSED`). The database CI job now starts Supabase and runs reset, pgTAP and type generation.
- The merged-main lint, typecheck, unit tests and production build passed. No hosted database was changed. Generated types still need to be checked in a working Supabase runtime.

### Next steps

1. Push this merge commit to `origin/main` and review the GitHub Actions database job results.
2. Once database migrations and RLS tests pass, apply the pending migrations to the hosted DEVELOPMENT database with the Supabase CLI.
3. Before using rate-limited endpoints or the seed command, fill `RATE_LIMIT_HMAC_SECRET` and `SUPABASE_SUPER_ADMIN_EMAIL` in local/deployment environment settings. `NEXT_PUBLIC_APP_URL` is set to localhost for local development and should use the canonical origin in deployment.
