# Project progress

## Feature 01: Repository and project setup

**Status:** implementation complete locally; GitHub Actions and Vercel deployment still need to run against the pushed feature branch.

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
- `npm run db:reset` — blocked because the local Supabase database service is unavailable. No Docker CLI/runtime is installed, and this feature has no migrations or RLS tests yet.

### Next steps

1. Push `feature/01-project-setup`, open a PR to `main` and confirm CI and the Vercel Preview deployment pass.
2. Merge with a merge commit after checks pass.
3. In Vercel, connect this GitHub repository, set `main` as Production Branch, and add the DEVELOPMENT Supabase URL, publishable key and secret key to both Production and Preview environments.

Database reset and RLS tests await migrations from later features and a local Docker-compatible runtime.
