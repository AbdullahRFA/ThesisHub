create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete restrict,
  actor_id uuid references auth.users(id) on delete restrict,
  action text not null check (length(action) between 1 and 120),
  record_type text not null check (length(record_type) between 1 and 120),
  record_id uuid,
  old_value jsonb,
  new_value jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index audit_logs_department_created_idx
  on public.audit_logs (department_id, created_at desc);
create index audit_logs_actor_created_idx
  on public.audit_logs (actor_id, created_at desc);

create or replace function private.prevent_audit_log_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit entries are append-only' using errcode = '55000';
end;
$$;

create trigger audit_logs_append_only
  before update or delete on public.audit_logs
  for each row execute function private.prevent_audit_log_mutation();

alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from public, anon, authenticated, service_role;
grant select on public.audit_logs to authenticated;
grant select, insert on public.audit_logs to service_role;

create policy audit_logs_read_department on public.audit_logs
  for select to authenticated
  using (
    private.is_super_admin()
    or private.has_department_role(department_id, array['chairman']::public.app_role[])
  );

revoke execute on function private.prevent_audit_log_mutation() from public, anon, authenticated, service_role;

