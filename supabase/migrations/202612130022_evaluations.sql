create type public.evaluation_status as enum ('draft', 'published', 'amended');

create table public.evaluator_assignments (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  group_id uuid not null,
  criterion text not null check (length(trim(criterion)) between 1 and 120),
  evaluator_user_id uuid not null references public.profiles(user_id),
  appointed_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  foreign key (group_id, session_id) references public.groups(id, session_id) on delete cascade,
  foreign key (session_id, evaluator_user_id) references public.teacher_sessions(session_id, teacher_user_id) on delete cascade,
  unique (group_id, criterion, evaluator_user_id),
  unique (id, group_id, session_id, criterion)
);

create table public.evaluations (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null,
  group_id uuid not null,
  session_id uuid not null,
  criterion text not null,
  student_user_id uuid references public.profiles(user_id) on delete cascade,
  mark numeric not null check (mark >= 0),
  feedback text check (feedback is null or length(feedback) <= 4000),
  status public.evaluation_status not null default 'draft',
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (assignment_id, group_id, session_id, criterion)
    references public.evaluator_assignments(id, group_id, session_id, criterion) on delete cascade,
  foreign key (group_id, session_id) references public.groups(id, session_id) on delete cascade,
  unique nulls not distinct (assignment_id, student_user_id),
  check ((status = 'draft' and published_at is null) or (status in ('published','amended') and published_at is not null))
);

create index evaluator_assignments_evaluator_idx on public.evaluator_assignments(evaluator_user_id, session_id, group_id);
create index evaluations_group_status_idx on public.evaluations(group_id, status, criterion);
create index evaluations_evaluator_idx on public.evaluations(assignment_id, status);

alter table public.evaluator_assignments enable row level security;
alter table public.evaluations enable row level security;
revoke all on public.evaluator_assignments, public.evaluations from public, anon, authenticated, service_role;
grant select on public.evaluator_assignments, public.evaluations to authenticated, service_role;
grant select, insert, update, delete on public.evaluator_assignments, public.evaluations to service_role;

create policy evaluator_assignments_authorized_read on public.evaluator_assignments for select to authenticated using (
  exists (
    select 1 from public.academic_sessions s
    where s.id = evaluator_assignments.session_id
      and (
        private.has_department_role(s.department_id, array['chairman','super_admin']::public.app_role[])
        or evaluator_user_id = (select auth.uid())
        or exists (
          select 1 from public.allocations a join public.allocation_runs r on r.id = a.run_id
          where a.group_id = evaluator_assignments.group_id and a.teacher_user_id = (select auth.uid()) and r.status = 'published'
        )
      )
  )
);

create policy evaluations_authorized_read on public.evaluations for select to authenticated using (
  exists (
    select 1 from public.academic_sessions s
    where s.id = evaluations.session_id
      and (
        private.has_department_role(s.department_id, array['chairman','super_admin']::public.app_role[])
        or exists (
          select 1 from public.evaluator_assignments ea
          where ea.id = evaluations.assignment_id and ea.evaluator_user_id = (select auth.uid())
        )
        or (
          evaluations.status in ('published','amended')
          and exists (select 1 from public.group_members gm where gm.group_id = evaluations.group_id and gm.student_user_id = (select auth.uid()))
          and (evaluations.student_user_id is null or evaluations.student_user_id = (select auth.uid()))
        )
      )
  )
);
