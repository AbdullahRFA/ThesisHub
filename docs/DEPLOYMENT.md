# Deployment guide

## Environments

Use separate Supabase projects and Vercel environments for local, Preview and Production. Production must not share the DEVELOPMENT project. Do not point an environment at a database until local migration reset, pgTAP/RLS tests and generated types have passed.

## Release checklist

1. Confirm the branch is merged into `main`; run lint, typecheck, unit, browser and production-build checks.
2. Run `npm run db:reset`, `npm run test:rls` and `npm run db:types:local` with Docker available. Review and commit generated types. Apply migrations to the hosted DEVELOPMENT project only after local verification.
3. Create the production Supabase project and choose plans whose backups, availability, storage and file-size limits meet SRS 8 and 9. Record the plan decision and recovery owner.
4. Configure Vercel environment variables from `.env.example`, using production-only secrets and the canonical HTTPS `NEXT_PUBLIC_APP_URL`. Keep `SUPABASE_SECRET_KEY`, mail and scanner secrets server-side.
5. Set Supabase Auth Site URL and callback allow-list, Google OAuth redirect URLs if enabled, verified SMTP, Resend sender/domain, private Storage buckets, ClamAV connectivity and secret-protected Supabase Cron jobs.
6. Apply the verified migrations to production, seed the first Super Admin with `npm run db:seed-super-admin`, and verify the invitation without creating test thesis records.
7. Deploy the `main` commit from Vercel, then smoke-test login/logout, role redirects, one approved account journey, private file scan/download behavior and Cron authorization. Verify server and browser logs.
8. Tag `v1.0.0` only after smoke tests and the backup/restore exercise pass.

Never use the seed command with a real user or production project until the intended email and project are verified. Never deploy with a missing ClamAV scanner; uploads must remain blocked until scanning works.

For Google OAuth, configure the Google client ID/secret in Supabase and authorize Supabase's `/auth/v1/callback` in Google Cloud. The separate ThesisHub `/auth/callback` belongs in Supabase's redirect allow-list. See [Google OAuth setup](./GOOGLE-OAUTH-SETUP.md).
