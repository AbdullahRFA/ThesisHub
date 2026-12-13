create type public.allocation_run_status as enum ('running', 'draft', 'failed', 'published', 'discarded');

create table public.allocation_runs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  input_snapshot jsonb not null,
  ranking_method public.session_ranking_method not null,
  status public.allocation_run_status not null default 'running',
  run_by uuid not null references public.profiles(user_id),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  published_at timestamptz,
  failure text,
  unique (id, session_id),
  check (jsonb_typeof(input_snapshot) = 'object'),
  check ((status = 'published') = (published_at is not null))
);

create unique index allocation_runs_one_open_per_session_idx
  on public.allocation_runs(session_id) where status in ('running', 'draft');
create index allocation_runs_session_idx on public.allocation_runs(session_id, started_at desc);

create table public.allocations (
  id uuid primary key default gen_random_uuid(),
  run_id uuid not null,
  session_id uuid not null,
  group_id uuid not null references public.groups(id) on delete cascade,
  teacher_user_id uuid references public.teacher_profiles(user_id) on delete restrict,
  reason jsonb not null,
  override_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (run_id, group_id),
  foreign key (run_id, session_id) references public.allocation_runs(id, session_id) on delete cascade,
  check (jsonb_typeof(reason) = 'object'),
  check (override_reason is null or length(trim(override_reason)) between 1 and 1000)
);

create index allocations_session_teacher_idx on public.allocations(session_id, teacher_user_id) where teacher_user_id is not null;
create index allocations_group_idx on public.allocations(group_id, created_at desc);
alter table public.allocation_runs enable row level security;
alter table public.allocations enable row level security;
revoke all on public.allocation_runs, public.allocations from public, anon, authenticated, service_role;
grant select on public.allocation_runs, public.allocations to authenticated, service_role;
grant insert, update, delete on public.allocation_runs, public.allocations to service_role;

create policy allocation_runs_staff_or_published_assignee_read on public.allocation_runs
  for select to authenticated using (
    exists (select 1 from public.academic_sessions s where s.id=session_id
      and private.has_department_role(s.department_id, array['chairman','super_admin']::public.app_role[]))
    or (status='published' and exists (
      select 1 from public.allocations a join public.groups g on g.id=a.group_id
      where a.run_id=allocation_runs.id and (
        exists (select 1 from public.group_members gm where gm.group_id=g.id and gm.student_user_id=(select auth.uid()))
        or a.teacher_user_id=(select auth.uid())
      )
    ))
  );
create policy allocations_staff_or_published_assignee_read on public.allocations
  for select to authenticated using (
    exists (select 1 from public.academic_sessions s where s.id=session_id
      and private.has_department_role(s.department_id, array['chairman','super_admin']::public.app_role[]))
    or (exists (select 1 from public.allocation_runs r where r.id=run_id and r.status='published') and (
      teacher_user_id=(select auth.uid())
      or exists (select 1 from public.group_members gm where gm.group_id=allocations.group_id and gm.student_user_id=(select auth.uid()))
    ))
  );
