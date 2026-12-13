create or replace function public.replace_evaluator_assignments(
  p_session_id uuid,
  p_actor_id uuid,
  p_assignments jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.academic_sessions%rowtype;
  v_item jsonb;
  v_group_id uuid;
  v_criterion text;
  v_teacher_ids uuid[];
  v_supervisor_id uuid;
  v_mode text;
  v_old jsonb;
  v_new jsonb;
  v_student uuid;
  v_teacher uuid;
begin
  select * into v_session from public.academic_sessions where id = p_session_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Portal not found'; end if;
  if not exists (select 1 from public.user_roles ur where ur.user_id=p_actor_id and ur.department_id=v_session.department_id and ur.role='chairman')
     and not exists (select 1 from public.user_roles ur where ur.user_id=p_actor_id and ur.role='super_admin') then
    raise exception using errcode = '42501', message = 'Chairman permission required';
  end if;
  if v_session.status in ('setup','data_deleted') then raise exception using errcode = '23514', message = 'Evaluators can be appointed after the portal opens'; end if;
  if pg_catalog.jsonb_typeof(p_assignments) <> 'array' or pg_catalog.jsonb_array_length(p_assignments) < 1 then
    raise exception using errcode = '22023', message = 'At least one group criterion assignment is required';
  end if;
  for v_item in select value from pg_catalog.jsonb_array_elements(p_assignments) loop
    v_group_id := (v_item->>'groupId')::uuid;
    v_criterion := v_item->>'criterion';
    if not exists(select 1 from public.groups where id=v_group_id and session_id=p_session_id and state='assigned') then
      raise exception using errcode = '23514', message = 'Group must have a published supervisor allocation';
    end if;
    if not exists(select 1 from pg_catalog.jsonb_array_elements(v_session.rubric) x where x->>'name'=v_criterion) then
      raise exception using errcode = '22023', message = 'Criterion is not part of the portal rubric';
    end if;
    v_mode := v_session.evaluator_modes->>v_criterion;
    if v_mode is null or v_mode not in ('supervisor','others','both') then raise exception using errcode = '23514', message = 'Evaluator mode is not configured for this criterion'; end if;
    select a.teacher_user_id into v_supervisor_id
      from public.allocations a join public.allocation_runs r on r.id=a.run_id
      where a.group_id=v_group_id and a.session_id=p_session_id and r.status='published' and a.teacher_user_id is not null;
    if v_supervisor_id is null then raise exception using errcode = '23514', message = 'Group has no published supervisor'; end if;
    if exists(select 1 from public.evaluations e where e.group_id=v_group_id and e.criterion=v_criterion) then
      raise exception using errcode = '23514', message = 'Evaluators cannot be changed after marking has started';
    end if;
    select coalesce(pg_catalog.array_agg(value::uuid), array[]::uuid[]) into v_teacher_ids
      from pg_catalog.jsonb_array_elements_text(v_item->'teacherUserIds') as values(value);
    if pg_catalog.cardinality(v_teacher_ids)=0 or pg_catalog.cardinality(v_teacher_ids)<>(select count(distinct id) from pg_catalog.unnest(v_teacher_ids) as items(id)) then
      raise exception using errcode = '22023', message = 'Select one or more distinct evaluators';
    end if;
    if exists (
      select 1 from pg_catalog.unnest(v_teacher_ids) t(id)
      where not exists(select 1 from public.teacher_sessions ts where ts.session_id=p_session_id and ts.teacher_user_id=t.id and ts.available)
         or (v_mode='supervisor' and t.id<>v_supervisor_id)
         or (v_mode='others' and t.id=v_supervisor_id)
    ) then raise exception using errcode = '23514', message = 'Evaluator does not match portal mode or teacher availability'; end if;
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('evaluatorUserId',ea.evaluator_user_id) order by ea.evaluator_user_id), '[]'::jsonb)
      into v_old from public.evaluator_assignments ea where ea.group_id=v_group_id and ea.criterion=v_criterion;
    delete from public.evaluator_assignments where group_id=v_group_id and criterion=v_criterion;
    foreach v_teacher in array v_teacher_ids loop
      insert into public.evaluator_assignments(session_id,group_id,criterion,evaluator_user_id,appointed_by)
      values(p_session_id,v_group_id,v_criterion,v_teacher,p_actor_id);
    end loop;
    select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('evaluatorUserId',x) order by x) into v_new from pg_catalog.unnest(v_teacher_ids) x;
    insert into public.audit_logs(department_id,actor_id,action,record_type,record_id,old_value,new_value)
      values(v_session.department_id,p_actor_id,'evaluation.evaluators_appointed','group_criterion',v_group_id::text||':'||v_criterion,v_old,v_new);
    foreach v_teacher in array v_teacher_ids loop
      insert into public.notifications(department_id,recipient_id,event,data,email_status,email_queued_at)
      values(v_session.department_id,v_teacher,'evaluation.appointed',pg_catalog.jsonb_build_object('sessionId',p_session_id,'groupId',v_group_id,'criterion',v_criterion),'pending',pg_catalog.now());
    end loop;
    for v_student in select gm.student_user_id from public.group_members gm where gm.group_id=v_group_id loop
      insert into public.notifications(department_id,recipient_id,event,data,email_status,email_queued_at)
      values(v_session.department_id,v_student,'evaluation.evaluators_assigned',pg_catalog.jsonb_build_object('sessionId',p_session_id,'groupId',v_group_id,'criterion',v_criterion),'pending',pg_catalog.now());
    end loop;
  end loop;
end;
$$;

revoke all on function public.replace_evaluator_assignments(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.replace_evaluator_assignments(uuid,uuid,jsonb) to service_role;
