create type public.session_status as enum ('setup', 'open', 'closed', 'data_deleted');
create type public.session_ranking_method as enum ('highest_member_cgpa', 'group_average_cgpa');
create type public.session_marking_mode as enum ('individual', 'group');
create type public.session_member_status as enum ('pending', 'active', 'rejected', 'removed');

create table public.academic_sessions (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  batch text not null check (length(trim(batch)) between 1 and 80),
  name text not null check (length(trim(name)) between 1 and 160),
  group_size_limit integer not null default 2 check (group_size_limit between 1 and 20),
  minimum_preferences integer not null default 1 check (minimum_preferences >= 0),
  ranking_method public.session_ranking_method not null default 'highest_member_cgpa',
  default_capacity integer not null default 2 check (default_capacity >= 0),
  marking_mode public.session_marking_mode not null default 'group',
  rubric jsonb not null default '[{"name":"Literature Review","marks":20},{"name":"Methodology","marks":20},{"name":"Implementation","marks":30},{"name":"Presentation","marks":15},{"name":"Final Report","marks":15}]'::jsonb,
  evaluator_modes jsonb not null default '{}'::jsonb,
  group_deadline timestamptz,
  preference_deadline timestamptz,
  retention_date timestamptz,
  status public.session_status not null default 'setup',
  opened_at timestamptz,
  created_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (department_id, batch),
  check (jsonb_typeof(rubric) = 'array'),
  check (jsonb_typeof(evaluator_modes) = 'object')
);

create table public.teacher_sessions (
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  teacher_user_id uuid not null references public.teacher_profiles(user_id) on delete cascade,
  capacity integer not null default 2 check (capacity >= 0),
  available boolean not null default true,
  enrolled_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (session_id, teacher_user_id)
);

create table public.session_members (
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  student_user_id uuid not null references public.profiles(user_id) on delete cascade,
  status public.session_member_status not null default 'pending',
  matched_batch boolean not null default false,
  joined_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(user_id),
  reviewed_at timestamptz,
  primary key (session_id, student_user_id),
  check ((status = 'pending' and reviewed_by is null and reviewed_at is null) or status <> 'pending')
);

create table public.session_join_codes (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  code_hash text not null unique,
  code_hint text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now()
);

create index academic_sessions_department_status_idx on public.academic_sessions(department_id, status);
create index session_join_codes_session_expiry_idx on public.session_join_codes(session_id, expires_at) where revoked_at is null;
create index session_members_student_idx on public.session_members(student_user_id, status);

create or replace function private.can_read_session(target_session_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.academic_sessions s where s.id = target_session_id
    and (private.has_department_role(s.department_id, array['chairman','super_admin']::public.app_role[])
      or exists (select 1 from public.session_members m where m.session_id=s.id and m.student_user_id=(select auth.uid()) and m.status='active')
      or exists (select 1 from public.teacher_sessions t where t.session_id=s.id and t.teacher_user_id=(select auth.uid()))))
$$;

alter table public.academic_sessions enable row level security;
alter table public.teacher_sessions enable row level security;
alter table public.session_members enable row level security;
alter table public.session_join_codes enable row level security;
revoke all on public.academic_sessions, public.teacher_sessions, public.session_members, public.session_join_codes from anon, authenticated;
grant select on public.academic_sessions, public.teacher_sessions, public.session_members to authenticated;

create policy sessions_read on public.academic_sessions for select to authenticated using (private.can_read_session(id));
create policy teacher_sessions_read on public.teacher_sessions for select to authenticated using (private.can_read_session(session_id));
create policy members_read on public.session_members for select to authenticated using (
  student_user_id=(select auth.uid()) or private.can_read_session(session_id));
create policy join_codes_staff_read on public.session_join_codes for select to authenticated using (
  exists(select 1 from public.academic_sessions s where s.id=session_id and private.has_department_role(s.department_id,array['chairman','super_admin']::public.app_role[])));

revoke execute on function private.can_read_session(uuid) from public, anon;
grant execute on function private.can_read_session(uuid) to authenticated, service_role;
