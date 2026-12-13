create or replace function public.override_allocation(p_run_id uuid,p_group_id uuid,p_teacher_user_id uuid,p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_session_id uuid;
  v_status public.allocation_run_status;
  v_old_teacher uuid;
  v_capacity integer;
  v_load integer;
begin
  if p_reason is null or length(trim(p_reason)) not between 1 and 1000 then
    raise exception using errcode='22023',message='Override reason is required';
  end if;
  select session_id,status into v_session_id,v_status from public.allocation_runs where id=p_run_id;
  if not found then raise exception using errcode='P0002',message='Allocation run not found'; end if;
  perform 1 from public.academic_sessions where id=v_session_id for update;
  select status into v_status from public.allocation_runs where id=p_run_id for update;
  if v_status not in ('draft','published') then raise exception using errcode='23514',message='Only draft or published allocations can be overridden'; end if;
  select teacher_user_id into v_old_teacher from public.allocations where run_id=p_run_id and group_id=p_group_id for update;
  if not found then raise exception using errcode='P0002',message='Group allocation not found'; end if;

  if p_teacher_user_id is not null then
    select capacity into v_capacity from public.teacher_sessions where session_id=v_session_id and teacher_user_id=p_teacher_user_id and available for update;
    if not found then raise exception using errcode='23514',message='Choose an available teacher enrolled in this portal'; end if;
    select count(*)::integer into v_load from public.allocations a join public.allocation_runs r on r.id=a.run_id
      where a.session_id=v_session_id and a.teacher_user_id=p_teacher_user_id and a.id<>(select id from public.allocations where run_id=p_run_id and group_id=p_group_id)
        and (r.status='published' or (r.status='draft' and r.id=p_run_id));
    if v_load >= v_capacity then raise exception using errcode='23514',message='Teacher capacity is full'; end if;
  end if;

  update public.allocations set teacher_user_id=p_teacher_user_id,override_reason=trim(p_reason),updated_at=pg_catalog.clock_timestamp()
   where run_id=p_run_id and group_id=p_group_id;
  if v_status='published' and p_teacher_user_id is not null then
    update public.groups set state='assigned',updated_at=pg_catalog.clock_timestamp() where id=p_group_id;
  end if;
end;
$$;

create or replace function public.discard_allocation_run(p_run_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_session_id uuid;
begin
  select session_id into v_session_id from public.allocation_runs where id=p_run_id;
  if not found then raise exception using errcode='P0002',message='Allocation run not found'; end if;
  perform 1 from public.academic_sessions where id=v_session_id for update;
  update public.allocation_runs set status='discarded' where id=p_run_id and status='draft';
  if not found then raise exception using errcode='23514',message='Only a draft run can be discarded'; end if;
  return v_session_id;
end;
$$;

revoke execute on function public.override_allocation(uuid,uuid,uuid,text) from public,anon,authenticated;
revoke execute on function public.discard_allocation_run(uuid) from public,anon,authenticated;
grant execute on function public.override_allocation(uuid,uuid,uuid,text) to service_role;
grant execute on function public.discard_allocation_run(uuid) to service_role;
