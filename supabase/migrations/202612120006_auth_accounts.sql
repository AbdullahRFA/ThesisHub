-- Student accounts are explicitly assigned by the rate-limited signup route;
-- they have no department until they join a portal. Invited staff roles are
-- assigned by the authorized server invitation endpoint.
alter table public.user_roles drop constraint user_roles_department_requirement;
alter table public.user_roles add constraint user_roles_department_requirement check (
  (role = 'super_admin' and department_id is null)
  or (role = 'student' and department_id is null)
  or (role in ('student', 'teacher', 'chairman') and department_id is not null)
);

-- Global account events such as a Student login have no department context.
alter table public.audit_logs alter column department_id drop not null;

-- The service key is used only in server routes after role authorization.
grant insert, update, delete on public.user_roles to service_role;
grant insert, update on public.departments to service_role;

