create or replace function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid()) and p.active
  );
$$;

create or replace function private.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_active_user() and exists (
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
  select private.is_active_user() and exists (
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
  select private.is_super_admin() or (private.is_active_user() and exists (
    select 1
    from public.user_roles manager
    join public.user_roles managed using (department_id)
    where manager.user_id = (select auth.uid())
      and manager.role = 'chairman'
      and managed.user_id = target_user_id
  ));
$$;

drop policy profiles_read_self_or_managed on public.profiles;
create policy profiles_read_self_or_managed on public.profiles
  for select to authenticated
  using ((user_id = (select auth.uid()) and active) or private.can_manage_user(user_id));

drop policy user_roles_read_self_or_managed on public.user_roles;
create policy user_roles_read_self_or_managed on public.user_roles
  for select to authenticated
  using ((user_id = (select auth.uid()) and private.is_active_user()) or private.can_manage_user(user_id));

drop policy notifications_read_recipient on public.notifications;
create policy notifications_read_recipient on public.notifications
  for select to authenticated
  using (recipient_id = (select auth.uid()) and private.is_active_user());

drop policy notifications_mark_read on public.notifications;
create policy notifications_mark_read on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()) and private.is_active_user())
  with check (recipient_id = (select auth.uid()) and private.is_active_user());

revoke execute on function private.is_active_user() from public, anon;
grant execute on function private.is_active_user() to authenticated, service_role;
