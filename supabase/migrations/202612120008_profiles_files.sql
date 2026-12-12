create type public.file_scan_status as enum ('pending_upload', 'pending_scan', 'clean', 'rejected', 'scan_error');

create table public.student_records (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  student_id text not null unique check (length(trim(student_id)) between 1 and 80),
  registration_number text not null unique check (length(trim(registration_number)) between 1 and 80),
  batch text not null check (length(trim(batch)) between 1 and 80),
  cgpa numeric(4,2) check (cgpa between 0 and 4),
  cgpa_verified boolean not null default false,
  cgpa_verified_at timestamptz,
  cgpa_verified_by uuid references public.profiles(user_id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint student_records_verification_consistent check (
    (cgpa_verified and cgpa is not null and cgpa_verified_at is not null and cgpa_verified_by is not null)
    or (not cgpa_verified and cgpa_verified_at is null and cgpa_verified_by is null)
  )
);

create table public.teacher_profiles (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  designation text not null default '' check (length(designation) <= 160),
  availability boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  created_at timestamptz not null default now(),
  unique (department_id, name),
  unique (id, department_id)
);

create table public.student_tags (
  student_user_id uuid not null references public.student_records(user_id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (student_user_id, tag_id)
);

create table public.teacher_tags (
  teacher_user_id uuid not null references public.teacher_profiles(user_id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (teacher_user_id, tag_id)
);

create table public.upload_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(user_id) on delete cascade,
  department_id uuid references public.departments(id) on delete cascade,
  purpose text not null check (purpose in ('profile_photo', 'submission', 'task_attachment')),
  object_path text not null unique,
  original_name text not null check (length(original_name) between 1 and 255),
  content_type text not null,
  size_bytes bigint not null check (size_bytes between 1 and 10485760),
  scan_status public.file_scan_status not null default 'pending_upload',
  scan_attempts integer not null default 0 check (scan_attempts >= 0),
  scan_error text,
  created_at timestamptz not null default now(),
  scanned_at timestamptz
);

create index student_records_department_idx on public.student_records(department_id, batch);
create index teacher_profiles_department_idx on public.teacher_profiles(department_id);
create index upload_files_scan_retry_idx on public.upload_files(scan_status, created_at)
  where scan_status in ('pending_upload', 'pending_scan', 'scan_error');

alter table public.student_records enable row level security;
alter table public.teacher_profiles enable row level security;
alter table public.tags enable row level security;
alter table public.student_tags enable row level security;
alter table public.teacher_tags enable row level security;
alter table public.upload_files enable row level security;

revoke all on public.student_records, public.teacher_profiles, public.tags, public.student_tags, public.teacher_tags, public.upload_files from anon, authenticated;
grant select on public.student_records, public.teacher_profiles, public.tags, public.student_tags, public.teacher_tags to authenticated;
grant select on public.upload_files to authenticated;

create policy student_records_read_self_or_department_staff on public.student_records
  for select to authenticated using (
    (user_id = (select auth.uid()) and private.is_active_user())
    or private.has_department_role(department_id, array['chairman', 'super_admin']::public.app_role[])
  );
create policy teacher_profiles_read_department on public.teacher_profiles
  for select to authenticated using (
    private.has_department_role(department_id)
  );
create policy tags_read_department on public.tags
  for select to authenticated using (private.has_department_role(department_id));
create policy student_tags_read_self_or_department on public.student_tags
  for select to authenticated using (
    student_user_id = (select auth.uid()) or exists (
      select 1 from public.student_records sr where sr.user_id = student_user_id
        and private.has_department_role(sr.department_id)
    )
  );
create policy teacher_tags_read_department on public.teacher_tags
  for select to authenticated using (exists (
    select 1 from public.teacher_profiles tp where tp.user_id = teacher_user_id
      and private.has_department_role(tp.department_id)
  ));
create policy upload_files_read_owner_or_department_staff on public.upload_files
  for select to authenticated using (
    (owner_id = (select auth.uid()) and private.is_active_user())
    or (department_id is not null and private.has_department_role(department_id, array['chairman', 'super_admin']::public.app_role[]))
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('thesis-private', 'thesis-private', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/zip'])
on conflict (id) do update set public = false, file_size_limit = 10485760;

create policy thesis_private_upload_owner on storage.objects
  for insert to authenticated with check (
    bucket_id = 'thesis-private' and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy thesis_private_read_clean_file on storage.objects
  for select to authenticated using (
    bucket_id = 'thesis-private' and exists (
      select 1 from public.upload_files f
      where f.object_path = name and f.scan_status = 'clean'
        and (f.owner_id = (select auth.uid())
          or (f.department_id is not null and private.has_department_role(f.department_id, array['chairman', 'teacher', 'super_admin']::public.app_role[])))
    )
  );

revoke execute on function private.is_active_user() from public, anon;
grant execute on function private.is_active_user() to authenticated, service_role;
