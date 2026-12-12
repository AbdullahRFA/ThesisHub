alter table public.groups
  add column preference_submitted_at timestamptz;

create table public.preferences (
  group_id uuid not null references public.groups(id) on delete cascade,
  teacher_user_id uuid not null references public.teacher_profiles(user_id) on delete restrict,
  rank integer not null check (rank > 0),
  created_at timestamptz not null default now(),
  primary key (group_id, teacher_user_id),
  unique (group_id, rank)
);

create index preferences_teacher_idx on public.preferences(teacher_user_id, group_id);
alter table public.preferences enable row level security;
revoke all on public.preferences from public, anon, authenticated, service_role;
grant select on public.preferences to authenticated;
grant select on public.preferences to service_role;
create policy preferences_group_read on public.preferences for select to authenticated using (
  exists (select 1 from public.groups g where g.id=group_id and (
    exists (select 1 from public.group_members gm where gm.group_id=g.id and gm.student_user_id=(select auth.uid()))
    or private.has_department_role((select s.department_id from public.academic_sessions s where s.id=g.session_id), array['chairman','super_admin']::public.app_role[])
  ))
);

-- The only write path is this server-only transaction. It checks the deadline
-- after locking the portal, so a concurrent submission and deadline cannot race.
create or replace function public.submit_group_preferences(p_group_id uuid, p_teacher_user_ids uuid[])
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare
  v_session_id uuid;
  v_deadline timestamptz;
  v_status public.session_status;
  v_state public.group_state;
  v_minimum integer;
  v_available integer;
  v_effective_minimum integer;
  v_submitted_at timestamptz;
begin
  select session_id into v_session_id from public.groups where id=p_group_id;
  if not found then raise exception using errcode='P0002', message='Group not found'; end if;
  select preference_deadline, status, minimum_preferences into v_deadline, v_status, v_minimum
    from public.academic_sessions where id=v_session_id for update;
  select state into v_state from public.groups where id=p_group_id for update;
  if v_status <> 'open' then raise exception using errcode='23514', message='Portal is not open'; end if;
  if v_deadline is not null and v_deadline <= pg_catalog.now() then
    raise exception using errcode='23514', message='Preference deadline has passed';
  end if;
  if v_state not in ('pending','active') then raise exception using errcode='23514', message='Group must be confirmed before submitting preferences'; end if;
  if p_teacher_user_ids is null then p_teacher_user_ids := array[]::uuid[]; end if;
  if cardinality(p_teacher_user_ids) <> (select count(distinct teacher_user_id) from unnest(p_teacher_user_ids) as requested(teacher_user_id)) then
    raise exception using errcode='23505', message='A teacher cannot appear more than once';
  end if;
  if exists (select 1 from unnest(p_teacher_user_ids) as requested(teacher_user_id) where teacher_user_id is null) then
    raise exception using errcode='22023', message='Teacher IDs cannot be null';
  end if;
  select count(*)::integer into v_available from public.teacher_sessions ts
    where ts.session_id=v_session_id and ts.available;
  v_effective_minimum := least(v_minimum, v_available);
  if cardinality(p_teacher_user_ids)=0 and v_effective_minimum > 0 then
    raise exception using errcode='22023', message='At least one teacher must be ranked';
  end if;
  if cardinality(p_teacher_user_ids) < v_effective_minimum then
    raise exception using errcode='23514', message='Rank at least the portal minimum number of available teachers';
  end if;
  if exists (
    select 1 from unnest(p_teacher_user_ids) requested(teacher_user_id)
    where not exists (select 1 from public.teacher_sessions ts where ts.session_id=v_session_id and ts.teacher_user_id=requested.teacher_user_id and ts.available)
  ) then raise exception using errcode='23514', message='Preferences may include only available portal teachers'; end if;

  delete from public.preferences where group_id=p_group_id;
  insert into public.preferences(group_id, teacher_user_id, rank)
    select p_group_id, requested.teacher_user_id, requested.ordinality::integer
    from unnest(p_teacher_user_ids) with ordinality requested(teacher_user_id, ordinality);
  v_submitted_at := pg_catalog.clock_timestamp();
  update public.groups set state='active', preference_submitted_at=v_submitted_at, updated_at=v_submitted_at where id=p_group_id;
  return v_submitted_at;
end;
$$;

revoke execute on function public.submit_group_preferences(uuid,uuid[]) from public, anon, authenticated;
grant execute on function public.submit_group_preferences(uuid,uuid[]) to service_role;
