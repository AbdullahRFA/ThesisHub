create or replace function private.is_published_allocation_run(p_run_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.allocation_runs where id=p_run_id and status='published')
$$;
revoke execute on function private.is_published_allocation_run(uuid) from public,anon;
grant execute on function private.is_published_allocation_run(uuid) to authenticated,service_role;

drop policy allocations_staff_or_published_assignee_read on public.allocations;
create policy allocations_staff_or_published_assignee_read on public.allocations
  for select to authenticated using (
    exists (select 1 from public.academic_sessions s where s.id=session_id
      and private.has_department_role(s.department_id, array['chairman','super_admin']::public.app_role[]))
    or (private.is_published_allocation_run(run_id) and (
      teacher_user_id=(select auth.uid())
      or exists (select 1 from public.group_members gm where gm.group_id=allocations.group_id and gm.student_user_id=(select auth.uid()))
    ))
  );

create or replace function public.publish_allocation_run(p_run_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_session_id uuid;
  v_status public.allocation_run_status;
  v_teacher record;
  v_capacity integer;
  v_load integer;
  v_proposed integer;
begin
  select session_id,status into v_session_id,v_status from public.allocation_runs where id=p_run_id;
  if not found then raise exception using errcode='P0002',message='Allocation run not found'; end if;
  perform 1 from public.academic_sessions where id=v_session_id for update;
  select status into v_status from public.allocation_runs where id=p_run_id for update;
  if v_status <> 'draft' then raise exception using errcode='23514',message='Only a draft run can be published'; end if;
  if exists(select 1 from public.allocation_runs where session_id=v_session_id and status='published') then
    raise exception using errcode='23514',message='This portal already has a published allocation';
  end if;

  for v_teacher in
    select distinct teacher_user_id from public.allocations where run_id=p_run_id and teacher_user_id is not null order by teacher_user_id
  loop
    select capacity into v_capacity from public.teacher_sessions where session_id=v_session_id and teacher_user_id=v_teacher.teacher_user_id and available for update;
    if not found then raise exception using errcode='40001',message='A selected teacher is no longer available'; end if;
    select count(*)::integer into v_load from public.allocations a join public.allocation_runs r on r.id=a.run_id
      where a.session_id=v_session_id and a.teacher_user_id=v_teacher.teacher_user_id and r.status='published';
    select count(*)::integer into v_proposed from public.allocations where run_id=p_run_id and teacher_user_id=v_teacher.teacher_user_id;
    if v_load+v_proposed > v_capacity then raise exception using errcode='40001',message='Teacher capacity changed; revise the draft before publishing'; end if;
  end loop;

  update public.allocation_runs set status='published',published_at=pg_catalog.clock_timestamp(),completed_at=coalesce(completed_at,pg_catalog.clock_timestamp()) where id=p_run_id;
  update public.groups g set state='assigned',updated_at=pg_catalog.clock_timestamp()
    from public.allocations a where a.run_id=p_run_id and a.group_id=g.id and a.teacher_user_id is not null;

  -- The pgTAP transaction sets this private flag to exercise rollback after both writes.
  if pg_catalog.current_setting('app.test_fail_publication',true)='on' then
    raise exception using errcode='P0001',message='Forced publication failure for rollback verification';
  end if;
  return v_session_id;
end;
$$;

create or replace function private.lock_published_ranking_method()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.ranking_method is distinct from old.ranking_method and exists (
    select 1 from public.allocation_runs where session_id=old.id and status='published'
  ) then
    raise exception using errcode='23514',message='Ranking method is locked after allocation publication';
  end if;
  return new;
end;
$$;
create trigger academic_sessions_published_ranking_lock
before update of ranking_method on public.academic_sessions
for each row execute function private.lock_published_ranking_method();

revoke execute on function public.publish_allocation_run(uuid) from public,anon,authenticated;
grant execute on function public.publish_allocation_run(uuid) to service_role;
