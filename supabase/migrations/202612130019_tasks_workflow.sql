create type public.thesis_stage as enum (
  'proposal', 'literature_review', 'methodology', 'implementation', 'testing', 'final_thesis', 'defense'
);
create type public.task_status as enum ('open', 'approved', 'cancelled');

alter table public.groups alter column current_stage set default 'proposal';
alter table public.groups add constraint groups_current_stage_check check (
  current_stage is null or current_stage in ('proposal','literature_review','methodology','implementation','testing','final_thesis','defense')
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  title text not null check (length(trim(title)) between 1 and 160),
  description text not null default '' check (length(description) <= 10000),
  stage public.thesis_stage not null,
  deadline timestamptz,
  weight numeric(5,2) not null check (weight > 0 and weight <= 100),
  status public.task_status not null default 'open',
  has_submissions boolean not null default false,
  cancel_reason text check (cancel_reason is null or length(trim(cancel_reason)) between 1 and 1000),
  created_by uuid not null references public.profiles(user_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((status = 'cancelled') = (cancel_reason is not null))
);
create index tasks_group_stage_idx on public.tasks(group_id, stage, created_at);

create table public.task_attachments (
  task_id uuid not null references public.tasks(id) on delete cascade,
  upload_file_id uuid not null unique references public.upload_files(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (task_id, upload_file_id)
);

create or replace function private.is_group_supervisor(p_group_id uuid, p_user_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.allocations a
    join public.allocation_runs r on r.id=a.run_id and r.status='published'
    where a.group_id=p_group_id and a.teacher_user_id=p_user_id
  )
$$;
revoke execute on function private.is_group_supervisor(uuid,uuid) from public,anon;
grant execute on function private.is_group_supervisor(uuid,uuid) to authenticated,service_role;

alter table public.tasks enable row level security;
alter table public.task_attachments enable row level security;
revoke all on public.tasks, public.task_attachments from public, anon, authenticated, service_role;
grant select on public.tasks, public.task_attachments to authenticated, service_role;
grant insert, update, delete on public.tasks, public.task_attachments to service_role;

create policy tasks_assignee_read on public.tasks for select to authenticated using (
  private.is_group_supervisor(group_id)
  or exists (select 1 from public.group_members gm where gm.group_id=tasks.group_id and gm.student_user_id=(select auth.uid()))
  or exists (select 1 from public.groups g join public.academic_sessions s on s.id=g.session_id
    where g.id=tasks.group_id and private.has_department_role(s.department_id,array['chairman','super_admin']::public.app_role[]))
);
create policy task_attachments_assignee_read on public.task_attachments for select to authenticated using (
  exists (select 1 from public.tasks t where t.id=task_id and (
    private.is_group_supervisor(t.group_id)
    or exists (select 1 from public.group_members gm where gm.group_id=t.group_id and gm.student_user_id=(select auth.uid()))
    or exists (select 1 from public.groups g join public.academic_sessions s on s.id=g.session_id
      where g.id=t.group_id and private.has_department_role(s.department_id,array['chairman','super_admin']::public.app_role[]))
  ))
);

create or replace function public.group_task_progress(p_group_id uuid)
returns numeric language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(t.weight),0)::numeric(5,2) from public.tasks t
  where t.group_id=p_group_id and t.status='approved'
$$;
revoke execute on function public.group_task_progress(uuid) from public,anon;
grant execute on function public.group_task_progress(uuid) to authenticated,service_role;

create or replace function public.advance_group_stage(p_group_id uuid, p_actor_id uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare v_stage text; v_next text; v_total numeric;
begin
  select current_stage into v_stage from public.groups where id=p_group_id for update;
  if not found then raise exception using errcode='P0002', message='Group not found'; end if;
  if not private.is_group_supervisor(p_group_id,p_actor_id) then raise exception using errcode='42501', message='Only the assigned supervisor can advance this group'; end if;
  if v_stage is null then v_stage := 'proposal'; end if;
  if exists(select 1 from public.tasks where group_id=p_group_id and stage=v_stage::public.thesis_stage and status='open') then
    raise exception using errcode='23514', message='Approve every task in the current stage before advancing';
  end if;
  select coalesce(sum(weight),0) into v_total from public.tasks where group_id=p_group_id and status<>'cancelled';
  if v_total <> 100 then raise exception using errcode='23514', message='Task weights must total 100% before stage advancement'; end if;
  v_next := case v_stage when 'proposal' then 'literature_review' when 'literature_review' then 'methodology'
    when 'methodology' then 'implementation' when 'implementation' then 'testing' when 'testing' then 'final_thesis'
    when 'final_thesis' then 'defense' else null end;
  if v_next is null then raise exception using errcode='23514', message='The group is already at the final stage'; end if;
  update public.groups set current_stage=v_next,updated_at=pg_catalog.clock_timestamp() where id=p_group_id;
  return v_next;
end;
$$;
revoke execute on function public.advance_group_stage(uuid,uuid) from public,anon,authenticated;
grant execute on function public.advance_group_stage(uuid,uuid) to service_role;
