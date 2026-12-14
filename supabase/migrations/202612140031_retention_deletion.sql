alter table public.upload_files
  add column session_id uuid references public.academic_sessions(id) on delete set null;
create index upload_files_session_idx on public.upload_files(session_id) where session_id is not null;
update public.upload_files f set session_id=g.session_id
from public.submissions s join public.tasks t on t.id=s.task_id join public.groups g on g.id=t.group_id
where s.upload_file_id=f.id and f.session_id is null;
update public.upload_files f set session_id=g.session_id
from public.task_attachments a join public.tasks t on t.id=a.task_id join public.groups g on g.id=t.group_id
where a.upload_file_id=f.id and f.session_id is null;

create table public.retention_deletion_jobs (
  session_id uuid primary key,
  department_id uuid not null references public.departments(id) on delete restrict,
  requested_by uuid not null references public.profiles(user_id) on delete restrict,
  object_paths jsonb not null default '[]'::jsonb check (jsonb_typeof(object_paths) = 'array'),
  next_path_index integer not null default 0 check (next_path_index >= 0),
  status text not null default 'in_progress' check (status in ('in_progress','completed')),
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
alter table public.retention_deletion_jobs enable row level security;
revoke all on public.retention_deletion_jobs from public, anon, authenticated, service_role;
grant select, insert, update on public.retention_deletion_jobs to service_role;

alter table public.academic_sessions add column deletion_started_at timestamptz;

create or replace function private.reject_writes_during_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_session_id uuid; v_started_at timestamptz; v_group_id uuid; v_task_id uuid;
begin
  if tg_table_name in ('upload_files','session_members','session_join_codes','teacher_sessions','groups','group_members','allocation_runs','allocations','evaluator_assignments','evaluations','evaluation_results') then
    v_session_id := (pg_catalog.to_jsonb(new)->>'session_id')::uuid;
  elsif tg_table_name='invitations' then
    v_group_id := (pg_catalog.to_jsonb(new)->>'group_id')::uuid;
    select session_id into v_session_id from public.groups where id=v_group_id;
  elsif tg_table_name='tasks' then
    v_group_id := (pg_catalog.to_jsonb(new)->>'group_id')::uuid;
    select session_id into v_session_id from public.groups where id=v_group_id;
  elsif tg_table_name='preferences' then
    v_group_id := (pg_catalog.to_jsonb(new)->>'group_id')::uuid;
    select session_id into v_session_id from public.groups where id=v_group_id;
  elsif tg_table_name='task_attachments' then
    v_task_id := (pg_catalog.to_jsonb(new)->>'task_id')::uuid;
    select g.session_id into v_session_id from public.tasks t join public.groups g on g.id=t.group_id where t.id=v_task_id;
  elsif tg_table_name='submissions' then
    v_task_id := (pg_catalog.to_jsonb(new)->>'task_id')::uuid;
    select g.session_id into v_session_id from public.tasks t join public.groups g on g.id=t.group_id where t.id=v_task_id;
  end if;
  if v_session_id is not null then
    select deletion_started_at into v_started_at from public.academic_sessions where id=v_session_id for update;
    if v_started_at is not null then raise exception using errcode='55000', message='Portal retention deletion is in progress'; end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.reject_writes_during_retention() from public,anon,authenticated,service_role;

create trigger retention_upload_write_guard before insert or update on public.upload_files for each row execute function private.reject_writes_during_retention();
create trigger retention_session_member_write_guard before insert or update on public.session_members for each row execute function private.reject_writes_during_retention();
create trigger retention_join_code_write_guard before insert or update on public.session_join_codes for each row execute function private.reject_writes_during_retention();
create trigger retention_teacher_write_guard before insert or update on public.teacher_sessions for each row execute function private.reject_writes_during_retention();
create trigger retention_group_write_guard before insert or update on public.groups for each row execute function private.reject_writes_during_retention();
create trigger retention_group_member_write_guard before insert or update on public.group_members for each row execute function private.reject_writes_during_retention();
create trigger retention_allocation_run_write_guard before insert or update on public.allocation_runs for each row execute function private.reject_writes_during_retention();
create trigger retention_allocation_write_guard before insert or update on public.allocations for each row execute function private.reject_writes_during_retention();
create trigger retention_evaluator_write_guard before insert or update on public.evaluator_assignments for each row execute function private.reject_writes_during_retention();
create trigger retention_evaluation_write_guard before insert or update on public.evaluations for each row execute function private.reject_writes_during_retention();
create trigger retention_result_write_guard before insert or update on public.evaluation_results for each row execute function private.reject_writes_during_retention();
create trigger retention_invitation_write_guard before insert or update on public.invitations for each row execute function private.reject_writes_during_retention();
create trigger retention_task_write_guard before insert or update on public.tasks for each row execute function private.reject_writes_during_retention();
create trigger retention_preference_write_guard before insert or update on public.preferences for each row execute function private.reject_writes_during_retention();
create trigger retention_attachment_write_guard before insert or update on public.task_attachments for each row execute function private.reject_writes_during_retention();
create trigger retention_submission_write_guard before insert or update on public.submissions for each row execute function private.reject_writes_during_retention();

create or replace function public.begin_retention_deletion(p_session_id uuid, p_actor_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_session public.academic_sessions%rowtype; v_paths jsonb;
begin
  select * into v_session from public.academic_sessions where id=p_session_id for update;
  if not found or v_session.status='data_deleted' then raise exception using errcode='P0002', message='Portal not found or already deleted'; end if;
  update public.academic_sessions set deletion_started_at=coalesce(deletion_started_at,pg_catalog.clock_timestamp()) where id=p_session_id;
  select coalesce(pg_catalog.jsonb_agg(object_path order by created_at), '[]'::jsonb) into v_paths from public.upload_files where session_id=p_session_id;
  insert into public.retention_deletion_jobs(session_id,department_id,requested_by,object_paths)
  values(p_session_id,v_session.department_id,p_actor_id,v_paths) on conflict(session_id) do nothing;
end;
$$;
revoke execute on function public.begin_retention_deletion(uuid,uuid) from public,anon,authenticated;
grant execute on function public.begin_retention_deletion(uuid,uuid) to service_role;

create or replace function public.complete_retention_deletion(p_session_id uuid, p_actor_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_job public.retention_deletion_jobs%rowtype; v_session public.academic_sessions%rowtype; v_group_ids uuid[]; v_task_ids uuid[];
begin
  select * into v_job from public.retention_deletion_jobs where session_id=p_session_id for update;
  if not found or v_job.status='completed' then return; end if;
  if v_job.next_path_index < pg_catalog.jsonb_array_length(v_job.object_paths) then
    raise exception using errcode='23514', message='Storage deletion is not complete';
  end if;
  select * into v_session from public.academic_sessions where id=p_session_id for update;
  if not found then raise exception using errcode='P0002', message='Portal not found'; end if;
  select coalesce(pg_catalog.array_agg(id),array[]::uuid[]) into v_group_ids from public.groups where session_id=p_session_id;
  select coalesce(pg_catalog.array_agg(id),array[]::uuid[]) into v_task_ids from public.tasks where group_id=any(v_group_ids);

  insert into public.audit_logs(department_id,actor_id,action,record_type,record_id,old_value,new_value,reason)
  values(v_session.department_id,p_actor_id,'retention.data_deleted','academic_session',p_session_id::text,
    pg_catalog.jsonb_build_object('status',v_session.status),
    pg_catalog.jsonb_build_object('status','data_deleted','fileCount',pg_catalog.jsonb_array_length(v_job.object_paths)),
    'Chairman confirmed portal data deletion after export opportunity');

  delete from public.task_attachments where task_id=any(v_task_ids);
  delete from public.submissions where task_id=any(v_task_ids);
  delete from public.tasks where group_id=any(v_group_ids);
  delete from public.upload_files where session_id=p_session_id;
  delete from public.allocations where session_id=p_session_id;
  delete from public.allocation_runs where session_id=p_session_id;
  delete from public.notifications n where n.data->>'sessionId'=p_session_id::text
    or exists (select 1 from pg_catalog.unnest(v_group_ids) id where n.data->>'groupId'=id::text)
    or exists (select 1 from pg_catalog.unnest(v_task_ids) id where n.data->>'taskId'=id::text);
  delete from public.evaluator_assignments where session_id=p_session_id;
  delete from public.evaluations where session_id=p_session_id;
  delete from public.evaluation_results where session_id=p_session_id;
  delete from public.groups where session_id=p_session_id;
  delete from public.teacher_sessions where session_id=p_session_id;
  delete from public.session_members where session_id=p_session_id;
  delete from public.session_join_codes where session_id=p_session_id;
  update public.academic_sessions set status='data_deleted', updated_at=pg_catalog.clock_timestamp() where id=p_session_id;
  update public.retention_deletion_jobs set object_paths='[]'::jsonb,status='completed',completed_at=pg_catalog.clock_timestamp() where session_id=p_session_id;
end;
$$;
revoke execute on function public.complete_retention_deletion(uuid,uuid) from public,anon,authenticated;
grant execute on function public.complete_retention_deletion(uuid,uuid) to service_role;
