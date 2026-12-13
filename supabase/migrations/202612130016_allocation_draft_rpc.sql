create or replace function public.create_allocation_draft(
  p_session_id uuid,
  p_run_by uuid,
  p_input_snapshot jsonb,
  p_allocations jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_session public.academic_sessions%rowtype;
  v_run_id uuid;
  v_result_count integer;
  v_group_count integer;
  v_teacher record;
  v_current integer;
  v_proposed integer;
begin
  select * into v_session from public.academic_sessions where id=p_session_id for update;
  if not found then raise exception using errcode='P0002', message='Portal not found'; end if;
  if v_session.status not in ('open','closed') then raise exception using errcode='23514', message='Portal must be open or closed to run allocation'; end if;
  if exists (select 1 from public.allocation_runs where session_id=p_session_id and status='published') then
    raise exception using errcode='23514', message='A published allocation already exists for this portal';
  end if;
  if v_session.ranking_method::text <> p_input_snapshot->>'rankingMethod' then
    raise exception using errcode='40001', message='Portal ranking method changed during allocation; retry the run';
  end if;
  -- Serialize membership and CGPA verification edits against this portal snapshot.
  perform 1 from public.profiles p join public.group_members gm on gm.student_user_id=p.user_id
    join public.groups g on g.id=gm.group_id
    where g.session_id=p_session_id and g.state in ('pending','active') for update of p;
  perform 1 from public.student_records sr join public.group_members gm on gm.student_user_id=sr.user_id
    join public.groups g on g.id=gm.group_id
    where g.session_id=p_session_id and g.state in ('pending','active') for update of sr;
  -- Capacity and availability edits must wait until this snapshot has been checked and stored.
  perform 1 from public.teacher_sessions where session_id=p_session_id for update;
  if jsonb_typeof(p_allocations) <> 'array' then raise exception using errcode='22023', message='Allocation results must be an array'; end if;
  select count(*)::integer into v_group_count from public.groups where session_id=p_session_id and state in ('pending','active');
  select count(*)::integer into v_result_count from jsonb_array_elements(p_allocations);
  if v_result_count <> v_group_count then raise exception using errcode='40001', message='Eligible groups changed during allocation; retry the run'; end if;

  if exists (
    select 1 from public.groups g join public.group_members gm on gm.group_id=g.id
    left join public.student_records sr on sr.user_id=gm.student_user_id
    where g.session_id=p_session_id and g.state in ('pending','active')
      and (sr.user_id is null or not sr.cgpa_verified or sr.cgpa is null)
  ) then raise exception using errcode='23514', message='CGPA_UNVERIFIED'; end if;

  if exists (
    select 1 from jsonb_to_recordset(p_allocations) as a("groupId" uuid, "teacherId" uuid, reason jsonb)
    where not exists (select 1 from public.groups g where g.id=a."groupId" and g.session_id=p_session_id and g.state in ('pending','active'))
  ) then raise exception using errcode='23514', message='Allocation contains a group outside this portal'; end if;
  if exists (
    select 1 from jsonb_to_recordset(p_allocations) as a("groupId" uuid, "teacherId" uuid, reason jsonb)
    where a."teacherId" is not null and not exists (
      select 1 from public.teacher_sessions ts where ts.session_id=p_session_id and ts.teacher_user_id=a."teacherId" and ts.available
    )
  ) then raise exception using errcode='40001', message='A selected teacher is no longer available; retry the run'; end if;

  for v_teacher in select teacher_user_id, capacity from public.teacher_sessions where session_id=p_session_id and available for update loop
    select count(*)::integer into v_current from public.allocations a
      join public.allocation_runs r on r.id=a.run_id
      where a.session_id=p_session_id and a.teacher_user_id=v_teacher.teacher_user_id and r.status='published';
    select count(*)::integer into v_proposed from jsonb_to_recordset(p_allocations) as a("groupId" uuid,"teacherId" uuid,reason jsonb)
      where a."teacherId"=v_teacher.teacher_user_id;
    if v_proposed > greatest(0, v_teacher.capacity-v_current) then
      raise exception using errcode='40001', message='CAPACITY_CHANGED';
    end if;
  end loop;

  insert into public.allocation_runs(session_id,input_snapshot,ranking_method,status,run_by,completed_at)
  values (p_session_id,p_input_snapshot,v_session.ranking_method,'running',p_run_by,null) returning id into v_run_id;
  insert into public.allocations(run_id,session_id,group_id,teacher_user_id,reason)
    select v_run_id,p_session_id,a."groupId",a."teacherId",coalesce(a.reason,'{}'::jsonb)
    from jsonb_to_recordset(p_allocations) as a("groupId" uuid,"teacherId" uuid,reason jsonb);
  update public.allocation_runs set status='draft',completed_at=pg_catalog.clock_timestamp() where id=v_run_id;
  return v_run_id;
end;
$$;

create or replace function public.record_allocation_failure(p_session_id uuid,p_run_by uuid,p_input_snapshot jsonb,p_failure text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_run_id uuid;
begin
  insert into public.allocation_runs(session_id,input_snapshot,ranking_method,status,run_by,completed_at,failure)
  select p_session_id,p_input_snapshot,s.ranking_method,'failed',p_run_by,pg_catalog.clock_timestamp(),left(p_failure,1000)
  from public.academic_sessions s where s.id=p_session_id returning id into v_run_id;
  return v_run_id;
end;
$$;

-- The frozen snapshot contains CGPA inputs and is restricted to portal staff.
drop policy allocation_runs_staff_or_published_assignee_read on public.allocation_runs;
create policy allocation_runs_staff_read on public.allocation_runs
  for select to authenticated using (
    exists (select 1 from public.academic_sessions s where s.id=session_id
      and private.has_department_role(s.department_id, array['chairman','super_admin']::public.app_role[]))
  );

revoke execute on function public.create_allocation_draft(uuid,uuid,jsonb,jsonb) from public, anon, authenticated;
revoke execute on function public.record_allocation_failure(uuid,uuid,jsonb,text) from public, anon, authenticated;
grant execute on function public.create_allocation_draft(uuid,uuid,jsonb,jsonb) to service_role;
grant execute on function public.record_allocation_failure(uuid,uuid,jsonb,text) to service_role;
