create schema if not exists private;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

create type public.app_role as enum ('student', 'teacher', 'chairman', 'super_admin');

create table public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 160),
  code text not null unique check (code = upper(code) and length(code) between 2 and 20),
  timezone text not null default 'Asia/Dhaka',
  created_at timestamptz not null default now()
);

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 160),
  email text not null unique,
  photo_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  role public.app_role not null,
  department_id uuid references public.departments(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint user_roles_department_requirement check (
    (role = 'super_admin' and department_id is null)
    or (role <> 'super_admin' and department_id is not null)
  ),
  constraint user_roles_unique unique nulls not distinct (user_id, role, department_id)
);

create index user_roles_department_user_idx on public.user_roles (department_id, user_id);
create index user_roles_user_idx on public.user_roles (user_id);

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid()) and ur.role = 'super_admin'
  );
$$;

create or replace function private.has_department_role(
  target_department_id uuid,
  allowed_roles public.app_role[] default null
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_roles ur
    where ur.user_id = (select auth.uid())
      and ur.department_id = target_department_id
      and (allowed_roles is null or ur.role = any (allowed_roles))
  );
$$;

create or replace function private.can_manage_user(target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_super_admin() or exists (
    select 1
    from public.user_roles manager
    join public.user_roles managed using (department_id)
    where manager.user_id = (select auth.uid())
      and manager.role = 'chairman'
      and managed.user_id = target_user_id
  );
$$;

create or replace function private.create_profile_for_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id, full_name, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    lower(new.email)
  )
  on conflict (user_id) do update
    set email = excluded.email,
        updated_at = now();
  return new;
end;
$$;

create trigger on_auth_user_created_profile
  after insert or update of email on auth.users
  for each row execute function private.create_profile_for_auth_user();

alter table public.departments enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

revoke all on public.departments, public.profiles, public.user_roles from anon, authenticated;
grant select on public.departments, public.profiles, public.user_roles to authenticated;
grant update (full_name, photo_url) on public.profiles to authenticated;

create policy departments_read_members on public.departments
  for select to authenticated
  using (private.is_super_admin() or private.has_department_role(id));

create policy profiles_read_self_or_managed on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()) or private.can_manage_user(user_id));

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()) and active)
  with check (user_id = (select auth.uid()) and active);

create policy user_roles_read_self_or_managed on public.user_roles
  for select to authenticated
  using (user_id = (select auth.uid()) or private.can_manage_user(user_id));

revoke execute on function private.is_super_admin() from public, anon;
revoke execute on function private.has_department_role(uuid, public.app_role[]) from public, anon;
revoke execute on function private.can_manage_user(uuid) from public, anon;
revoke execute on function private.create_profile_for_auth_user() from public, anon, authenticated;
grant execute on function private.is_super_admin() to authenticated, service_role;
grant execute on function private.has_department_role(uuid, public.app_role[]) to authenticated, service_role;
grant execute on function private.can_manage_user(uuid) to authenticated, service_role;

