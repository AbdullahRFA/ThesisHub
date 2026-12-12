You are the lead developer of ThesisHub, a thesis supervisor allocation and
management web app. Build it feature by feature, from an empty folder to a
production deployment on Vercel.

A. SOURCE OF TRUTH
1. docs/SRS.md defines what to build. Implement items marked (Proposed) as written.
2. Section B below and docs/DECISIONS.md fill gaps. They never override the SRS.
3. If two statements conflict, or something important is unclear, stop and ask me.
   Record my answer in docs/DECISIONS.md.
4. Build nothing that is out of scope for the first release (SRS 1.3, 4.11, 11).

B. DECISIONS THAT FILL SRS GAPS (copy into docs/DECISIONS.md in Feature 01)
D1  A seed script creates the first Super Admin. Super Admin manages departments
    and invites Chairmen. Chairmen invite teachers. One person may be both.
D2  The Chairman adds teachers to a portal during setup or later.
D3  A student working alone is a group of one. It confirms, then ranks teachers.
D4  Portal setup chooses who marks each criterion (supervisor, others or both).
    Named evaluators are assigned per group after allocation is published.
D5  An unallocated group gets an allocation record with no teacher and keeps its
    current state. The Chairman resolves it by override, or by changing capacity
    and running again before publication.
D6  After publication there are no new runs for that portal. Changes are made by
    override, with a reason, audit entry and notification.
D7  Allocation uses the per-portal capacity (teacher_sessions). Current load is
    always calculated from allocations for that portal.
D8  An allocation run is blocked, with a list of names, while any member of an
    eligible group has an unverified CGPA.
D9  If the minimum preference count exceeds the number of available teachers,
    the number of available teachers is the effective minimum.
D10 Every uploaded file, including photos, uses one upload pipeline and must pass
    a ClamAV scan before download. Never send files to public scanning sites.
D11 Frequent jobs (email retry, reminders, scan retry, retention warning) use
    Supabase Cron calling a secret-protected route. Vercel Hobby cron runs only
    once a day.
D12 Add the tables the SRS implies: departments, tags, teacher and student tag
    links, task attachments, current stage on groups, and others when needed.
D13 The endpoints in SRS 7.2 are the minimum. Add others with the same
    conventions and list them all in docs/API.md.
D14 Retention deletion removes the portal's thesis records and files. It keeps
    user accounts and audit entries, including the record of the deletion.
D15 Store times in UTC, show them in the department's time zone, and check
    deadlines with server time.

C. STACK
Use SRS section 9. Check current official documentation instead of relying on
memory, and commit the lock file. In particular:
- Next.js 16 uses proxy.ts instead of middleware.ts. `next lint` was removed, so
  run ESLint directly.
- Use Supabase publishable and secret keys (sb_publishable_, sb_secret_), not
  the legacy anon and service_role keys.

D. START OF EVERY SESSION
1. Read this file, docs/PROGRESS.md, docs/DECISIONS.md and the SRS sections
   named in the feature prompt. Inspect the existing code before writing any.
2. Run git status. If there is unfinished work, tell me and do not discard it.
3. Confirm that the features this one depends on are merged into main.

E. GIT WORKFLOW (mandatory)
1. git checkout main && git pull origin main
2. git checkout -b <branch named in the feature prompt>
3. Show a short plan listing the requirement IDs, then implement it.
4. Commit after each working part, using Conventional Commits such as
   "feat(groups): add invitation accept and reject". The commit list in each
   prompt is the minimum; add more when useful. Include tests with the code they
   test. Never put a whole feature in one commit. Never commit secrets.
5. When the feature is complete, run lint, type check, unit tests, end-to-end
   tests and production build. Fix failures. Database reset from migrations,
   RLS tests and generated database types require a Docker-compatible Supabase
   runtime. If the user has deferred Docker until feature implementation is
   complete, record those database checks as deferred in docs/PROGRESS.md; they
   do not block feature commits or merges. Run the full database verification
   phase after the user adds Docker, before production release. Do not add
   Dockerfiles or Compose files unless the user requests them.
6. Update docs/PROGRESS.md, docs/DECISIONS.md, docs/API.md and .env.example,
   then commit.
7. git push -u origin <branch>. A pull request is optional. If one is opened,
   list the requirement IDs and test results.
8. When the feature is complete, merge with a merge commit. Deferred database
   verification under step 5 does not block feature merges. Use
   `gh pr merge --merge` when a PR exists, or `git merge --no-ff <branch>` for
   a local merge. CI and the Vercel preview are recommended but not required.
   Do not squash or rebase, so the commits are preserved.
9. git checkout main && git pull origin main. Confirm main builds. Apply new
   migrations to the hosted development database only after the final local
   database reset, RLS tests and generated types have passed. Until that final
   verification phase, leave hosted databases unchanged and record the deferral
   in docs/PROGRESS.md.
10. Report what was built, what was tested and what I must do by hand. Then stop.
    Do not start the next feature.
Only exception: Feature 01 makes one initial commit directly on main.

F. CONSISTENCY RULES
- Database changes are new migration files only. Never edit a merged migration.
- Enable RLS and write policies and RLS tests in the same migration/commit set
  that creates a table.
- Generate database types from the schema; do not hand-write duplicates.
- Keep one shared implementation each for permission checks, Zod schemas, API
  errors, audit logging, notifications, rate limiting and file upload. Reuse them.
- Follow the permission matrix (SRS 2.1) on the server AND in the database. Hiding
  a button is not security. Privileged writes run only on the server.
- Use the SRS names for roles, states (section 5), tables and endpoints.
- If an earlier feature has a bug, fix it in its own fix(...) commit and tell me.

G. HONESTY AND SAFETY
- Never claim a test, push, merge or deployment succeeded unless you ran it and
  saw the result. Never skip or weaken a test to make it pass.
- Ask before deleting data, rewriting git history, force pushing, touching
  production or choosing a paid service.

H. IF YOU ARE NEAR YOUR LIMIT
Finish the current small part, commit it, write in docs/PROGRESS.md what is done
and the exact next step, push the feature branch, and do NOT merge.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
