# ThesisHub

Thesis supervisor allocation and management for academic departments. The product scope and system requirements are in [docs/SRS.md](docs/SRS.md).

## Requirements

- Node.js 22 or newer
- npm
- Docker-compatible runtime for the full local Supabase stack

## Local development

```sh
npm ci
cp .env.example .env.local
npm run dev
```

Set local Supabase values in `.env.local`. To run the local database and Supabase services:

```sh
npm run db:start
```

The Supabase CLI prints a local publishable key and secret key. Keep the secret key server-side. After migrations are added, regenerate database types with `npm run db:types:local`.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run test:e2e
npm run build
```

## Deployment

Import the GitHub repository into Vercel and set `main` as the Production Branch. Until Feature 16, assign the DEVELOPMENT Supabase project values to both the Production and Preview environments. See [docs/PROGRESS.md](docs/PROGRESS.md) for the setup status.
