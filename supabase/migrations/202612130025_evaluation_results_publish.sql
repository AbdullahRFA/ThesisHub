create table public.evaluation_results (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null,
  session_id uuid not null,
  student_user_id uuid not null references public.profiles(user_id) on delete cascade,
  criterion_averages jsonb not null,
  total numeric not null check (total between 0 and 100),
  status public.evaluation_status not null default 'published' check (status in ('published','amended')),
  published_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (group_id, session_id) references public.groups(id, session_id) on delete cascade,
  unique (group_id, student_user_id),
  check (pg_catalog.jsonb_typeof(criterion_averages) = 'object')
);

create index evaluation_results_student_idx on public.evaluation_results(student_user_id, session_id);
alter table public.evaluation_results enable row level security;
revoke all on public.evaluation_results from public, anon, authenticated, service_role;
grant select on public.evaluation_results to authenticated, service_role;
grant select, insert, update, delete on public.evaluation_results to service_role;

create policy evaluation_results_authorized_read on public.evaluation_results for select to authenticated using (
  private.is_active_user() and exists (
    select 1 from public.academic_sessions s
    where s.id=session_id and (
      private.has_department_role(s.department_id,array['chairman','super_admin']::public.app_role[])
      or exists (select 1 from public.evaluator_assignments ea where ea.group_id=evaluation_results.group_id and ea.evaluator_user_id=(select auth.uid()))
      or (evaluation_results.status in ('published','amended') and student_user_id=(select auth.uid())
          and exists(select 1 from public.group_members gm where gm.group_id=evaluation_results.group_id and gm.student_user_id=(select auth.uid())))
    )
  )
);

-- Evaluators' individual draft and component marks are never directly readable by students.
drop policy evaluations_authorized_read on public.evaluations;
create policy evaluations_authorized_read on public.evaluations for select to authenticated using (
  private.is_active_user() and exists (
    select 1 from public.academic_sessions s
    where s.id=session_id and (
      private.has_department_role(s.department_id,array['chairman','super_admin']::public.app_role[])
      or exists (select 1 from public.evaluator_assignments ea where ea.id=evaluations.assignment_id and ea.evaluator_user_id=(select auth.uid()))
    )
  )
);

create or replace function public.publish_group_evaluations(
  p_session_id uuid,
  p_group_id uuid,
  p_actor_id uuid
)
returns setof public.evaluation_results
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.academic_sessions%rowtype;
  v_group public.groups%rowtype;
  v_student uuid;
  v_scores jsonb;
  v_total numeric;
  v_published_at timestamptz := pg_catalog.now();
begin
  select * into v_session from public.academic_sessions where id=p_session_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Portal not found'; end if;
  if not exists(select 1 from public.user_roles ur where ur.user_id=p_actor_id and ur.role='super_admin')
     and not exists(select 1 from public.user_roles ur where ur.user_id=p_actor_id and ur.role='chairman' and ur.department_id=v_session.department_id) then
    raise exception using errcode = '42501', message = 'Chairman permission required';
  end if;
  if v_session.status in ('setup','data_deleted') then raise exception using errcode = '23514', message = 'Portal is not available for evaluation publication'; end if;
  select * into v_group from public.groups where id=p_group_id and session_id=p_session_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Group not found'; end if;
  if v_group.state <> 'assigned' then raise exception using errcode = '23514', message = 'Only an assigned group can receive final marks'; end if;
  if not exists(select 1 from public.allocations a join public.allocation_runs r on r.id=a.run_id
      where a.group_id=p_group_id and a.session_id=p_session_id and a.teacher_user_id is not null and r.status='published') then
    raise exception using errcode = '23514', message = 'Group has no published supervisor';
  end if;
  if exists(select 1 from pg_catalog.jsonb_array_elements(v_session.rubric) c
      where not exists(select 1 from public.evaluator_assignments ea where ea.group_id=p_group_id and ea.criterion=c->>'name')) then
    raise exception using errcode = '23514', message = 'Every rubric criterion needs an appointed evaluator';
  end if;
  if v_session.marking_mode='group' then
    if exists(select 1 from public.evaluator_assignments ea left join public.evaluations e
        on e.assignment_id=ea.id and e.student_user_id is null and e.status='draft'
        where ea.group_id=p_group_id and e.id is null) then
      raise exception using errcode = '23514', message = 'Required draft marks are missing';
    end if;
  else
    if exists(select 1 from public.evaluator_assignments ea cross join public.group_members gm left join public.evaluations e
        on e.assignment_id=ea.id and e.student_user_id=gm.student_user_id and e.status='draft'
        where ea.group_id=p_group_id and gm.group_id=p_group_id and e.id is null) then
      raise exception using errcode = '23514', message = 'Required draft marks are missing';
    end if;
  end if;
  if not exists(select 1 from public.group_members where group_id=p_group_id) then
    raise exception using errcode = '23514', message = 'Group has no students';
  end if;

  if v_session.marking_mode='group' then
    select pg_catalog.jsonb_object_agg(scores.criterion,scores.average), pg_catalog.sum(scores.average)
      into v_scores,v_total
      from (select ea.criterion, pg_catalog.avg(e.mark) as average
        from public.evaluator_assignments ea join public.evaluations e on e.assignment_id=ea.id
        where ea.group_id=p_group_id and e.student_user_id is null and e.status='draft'
        group by ea.criterion) scores;
    for v_student in select gm.student_user_id from public.group_members gm where gm.group_id=p_group_id loop
      insert into public.evaluation_results(group_id,session_id,student_user_id,criterion_averages,total,status,published_at,updated_at)
        values(p_group_id,p_session_id,v_student,v_scores,v_total,'published',v_published_at,v_published_at);
    end loop;
  else
    for v_student in select gm.student_user_id from public.group_members gm where gm.group_id=p_group_id loop
      select pg_catalog.jsonb_object_agg(scores.criterion,scores.average), pg_catalog.sum(scores.average)
        into v_scores,v_total
        from (select ea.criterion, pg_catalog.avg(e.mark) as average
          from public.evaluator_assignments ea join public.evaluations e on e.assignment_id=ea.id
          where ea.group_id=p_group_id and e.student_user_id=v_student and e.status='draft'
          group by ea.criterion) scores;
      insert into public.evaluation_results(group_id,session_id,student_user_id,criterion_averages,total,status,published_at,updated_at)
        values(p_group_id,p_session_id,v_student,v_scores,v_total,'published',v_published_at,v_published_at);
    end loop;
  end if;
  update public.evaluations set status='published',published_at=v_published_at,updated_at=v_published_at where group_id=p_group_id and status='draft';
  update public.groups set state='completed',updated_at=v_published_at where id=p_group_id;
  insert into public.audit_logs(department_id,actor_id,action,record_type,record_id,old_value,new_value)
    values(v_session.department_id,p_actor_id,'evaluation.marks_published','group',p_group_id::text,
      pg_catalog.jsonb_build_object('state',v_group.state),
      pg_catalog.jsonb_build_object('state','completed','markingMode',v_session.marking_mode,'results',
        (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('studentUserId',er.student_user_id,'criterionAverages',er.criterion_averages,'total',er.total)) from public.evaluation_results er where er.group_id=p_group_id)));
  for v_student in select gm.student_user_id from public.group_members gm where gm.group_id=p_group_id loop
    insert into public.notifications(department_id,recipient_id,event,data,email_status,email_queued_at)
      values(v_session.department_id,v_student,'evaluation.marks_published',pg_catalog.jsonb_build_object('groupId',p_group_id),'pending',v_published_at);
  end loop;
  insert into public.notifications(department_id,recipient_id,event,data,email_status,email_queued_at)
    select v_session.department_id,ea.evaluator_user_id,'evaluation.final_marks_published',pg_catalog.jsonb_build_object('groupId',p_group_id),'pending',v_published_at
    from public.evaluator_assignments ea where ea.group_id=p_group_id;
  return query select * from public.evaluation_results where group_id=p_group_id order by student_user_id;
end;
$$;

revoke all on function public.publish_group_evaluations(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.publish_group_evaluations(uuid,uuid,uuid) to service_role;
