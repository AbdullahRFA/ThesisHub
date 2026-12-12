create type public.group_state as enum ('draft', 'pending', 'active', 'assigned', 'completed');
create type public.invitation_status as enum ('pending', 'accepted', 'rejected', 'cancelled', 'expired');

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 120),
  state public.group_state not null default 'draft',
  current_stage text,
  created_by uuid not null references public.profiles(user_id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, session_id)
);

create table public.group_members (
  group_id uuid not null,
  session_id uuid not null references public.academic_sessions(id) on delete cascade,
  student_user_id uuid not null references public.profiles(user_id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, student_user_id),
  unique (session_id, student_user_id),
  foreign key (group_id, session_id) references public.groups(id, session_id) on delete cascade
);

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups(id) on delete cascade,
  invitee_user_id uuid not null references public.profiles(user_id) on delete cascade,
  invited_by uuid not null references public.profiles(user_id),
  status public.invitation_status not null default 'pending',
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  responded_at timestamptz
);

create unique index invitations_one_pending_per_group_invitee_idx
  on public.invitations(group_id, invitee_user_id) where status = 'pending';
create index groups_session_state_idx on public.groups(session_id, state);
create index group_members_student_idx on public.group_members(student_user_id, session_id);
create index invitations_invitee_pending_idx on public.invitations(invitee_user_id, created_at desc) where status = 'pending';

-- Serialize all membership changes in a portal. The unique constraint above is a
-- second line of defense for the one-group-per-student rule.
create or replace function private.enforce_group_membership()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_limit integer;
  v_deadline timestamptz;
  v_preference_deadline timestamptz;
  v_status public.session_status;
  v_state public.group_state;
  v_count integer;
begin
  select s.group_size_limit, s.group_deadline, s.preference_deadline, s.status, g.state
    into v_limit, v_deadline, v_preference_deadline, v_status, v_state
    from public.academic_sessions s
    join public.groups g on g.session_id = s.id
   where s.id = new.session_id and g.id = new.group_id
   for update of s, g;
  if not found then raise exception using errcode = '23503', message = 'Group portal does not exist'; end if;
  if coalesce(pg_catalog.current_setting('app.group_membership_override', true), 'off') <> 'on' then
    if v_status <> 'open' then raise exception using errcode = '23514', message = 'Portal is not open for groups'; end if;
    if v_deadline is not null and v_deadline <= pg_catalog.now() then
      raise exception using errcode = '23514', message = 'Group formation deadline has passed';
    end if;
    if v_preference_deadline is not null and v_preference_deadline <= pg_catalog.now() then
      raise exception using errcode = '23514', message = 'Preferences are locked';
    end if;
    if v_state <> 'draft' then raise exception using errcode = '23514', message = 'Group membership is locked'; end if;
  end if;
  if not exists (select 1 from public.session_members m where m.session_id = new.session_id and m.student_user_id = new.student_user_id and m.status = 'active') then
    raise exception using errcode = '23514', message = 'Student is not an active portal member';
  end if;
  select count(*)::integer into v_count from public.group_members gm where gm.group_id = new.group_id;
  if v_count >= v_limit then raise exception using errcode = '23514', message = 'Group has reached its size limit'; end if;
  return new;
end;
$$;

create or replace function public.chairman_change_group_member(p_group_id uuid, p_student_user_id uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_session_id uuid;
begin
  select session_id into v_session_id from public.groups where id=p_group_id;
  if not found then raise exception using errcode = 'P0002', message = 'Group not found'; end if;
  perform 1 from public.academic_sessions where id=v_session_id for update;
  perform 1 from public.groups where id=p_group_id for update;
  if p_action = 'add' then
    perform pg_catalog.set_config('app.group_membership_override', 'on', true);
    insert into public.group_members(group_id,session_id,student_user_id) values(p_group_id,v_session_id,p_student_user_id);
    perform pg_catalog.set_config('app.group_membership_override', 'off', true);
  elsif p_action = 'remove' then
    delete from public.group_members where group_id=p_group_id and student_user_id=p_student_user_id;
    if not found then raise exception using errcode = 'P0002', message = 'Group member not found'; end if;
  else
    raise exception using errcode = '22023', message = 'Invalid membership action';
  end if;
end;
$$;

create trigger group_membership_limits
before insert on public.group_members for each row execute function private.enforce_group_membership();

create or replace function public.create_student_group(p_session_id uuid, p_name text, p_student_user_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_group_id uuid;
  v_status public.session_status;
  v_limit integer;
  v_deadline timestamptz;
  v_preference_deadline timestamptz;
begin
  select status, group_size_limit, group_deadline, preference_deadline into v_status, v_limit, v_deadline, v_preference_deadline
    from public.academic_sessions where id=p_session_id for update;
  if not found then raise exception using errcode = 'P0002', message = 'Portal not found'; end if;
  if v_status <> 'open' or (v_deadline is not null and v_deadline <= pg_catalog.now()) or (v_preference_deadline is not null and v_preference_deadline <= pg_catalog.now()) then
    raise exception using errcode = '23514', message = 'Portal is not accepting groups';
  end if;
  if not exists (select 1 from public.session_members m where m.session_id=p_session_id and m.student_user_id=p_student_user_id and m.status='active') then
    raise exception using errcode = '42501', message = 'Student is not an active portal member';
  end if;
  insert into public.groups(session_id,name,created_by) values (p_session_id,p_name,p_student_user_id) returning id into v_group_id;
  insert into public.group_members(group_id,session_id,student_user_id) values (v_group_id,p_session_id,p_student_user_id);
  return v_group_id;
end;
$$;

create or replace function private.enforce_group_invitation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_limit integer;
  v_deadline timestamptz;
  v_preference_deadline timestamptz;
  v_status public.session_status;
  v_state public.group_state;
  v_member_count integer;
begin
  select s.group_size_limit, s.group_deadline, s.preference_deadline, s.status, g.state
    into v_limit, v_deadline, v_preference_deadline, v_status, v_state
    from public.groups g join public.academic_sessions s on s.id = g.session_id
   where g.id = new.group_id for update of s, g;
  if not found then raise exception using errcode = '23503', message = 'Group does not exist'; end if;
  if v_limit = 1 then raise exception using errcode = '23514', message = 'Invitations are disabled for individual theses'; end if;
  if v_status <> 'open' or v_state <> 'draft' then raise exception using errcode = '23514', message = 'Group is not accepting invitations'; end if;
  if (v_deadline is not null and v_deadline <= pg_catalog.now()) or (v_preference_deadline is not null and v_preference_deadline <= pg_catalog.now()) then raise exception using errcode = '23514', message = 'Group formation is closed'; end if;
  if new.expires_at is distinct from v_deadline then new.expires_at := v_deadline; end if;
  select count(*)::integer into v_member_count from public.group_members gm where gm.group_id=new.group_id;
  if v_member_count >= v_limit then raise exception using errcode = '23514', message = 'Group has reached its size limit'; end if;
  if exists (select 1 from public.group_members gm where gm.group_id=new.group_id and gm.student_user_id=new.invitee_user_id) then
    raise exception using errcode = '23514', message = 'Student is already in this group';
  end if;
  if not exists (select 1 from public.group_members gm where gm.group_id=new.group_id and gm.student_user_id=new.invited_by) then
    raise exception using errcode = '42501', message = 'Only a group member can invite students';
  end if;
  if not exists (select 1 from public.session_members m where m.session_id = (select g.session_id from public.groups g where g.id=new.group_id) and m.student_user_id=new.invitee_user_id and m.status='active') then
    raise exception using errcode = '23514', message = 'Invitee is not an active portal member';
  end if;
  return new;
end;
$$;

create trigger group_invitation_limits
before insert on public.invitations for each row execute function private.enforce_group_invitation();

create or replace function public.confirm_student_group(p_group_id uuid, p_student_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_session_id uuid;
  v_status public.session_status;
  v_deadline timestamptz;
  v_preference_deadline timestamptz;
  v_state public.group_state;
begin
  select session_id into v_session_id from public.groups where id=p_group_id;
  if not found then raise exception using errcode = 'P0002', message = 'Group not found'; end if;
  -- Match the session-then-group lock order used by creation and acceptance.
  select status, group_deadline, preference_deadline into v_status, v_deadline, v_preference_deadline from public.academic_sessions where id=v_session_id for update;
  select state into v_state from public.groups where id=p_group_id for update;
  if not exists (select 1 from public.group_members where group_id=p_group_id and student_user_id=p_student_user_id) then
    raise exception using errcode = '42501', message = 'Only a group member can confirm';
  end if;
  if v_status <> 'open' or (v_deadline is not null and v_deadline <= pg_catalog.now()) or (v_preference_deadline is not null and v_preference_deadline <= pg_catalog.now()) then
    raise exception using errcode = '23514', message = 'Group formation is closed';
  end if;
  if v_state <> 'draft' then raise exception using errcode = '23514', message = 'Group is not a draft'; end if;
  update public.groups set state='pending', confirmed_at=pg_catalog.now(), updated_at=pg_catalog.now() where id=p_group_id;
  update public.invitations set status='cancelled', responded_at=pg_catalog.now() where group_id=p_group_id and status='pending';
end;
$$;

create or replace function public.leave_student_group(p_group_id uuid, p_student_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_session_id uuid;
  v_state public.group_state;
  v_preference_deadline timestamptz;
begin
  select session_id into v_session_id from public.groups where id=p_group_id;
  if not found then raise exception using errcode = 'P0002', message = 'Group not found'; end if;
  select preference_deadline into v_preference_deadline from public.academic_sessions where id=v_session_id for update;
  select state into v_state from public.groups where id=p_group_id for update;
  if not exists (select 1 from public.group_members where group_id=p_group_id and student_user_id=p_student_user_id) then
    raise exception using errcode = '42501', message = 'You are not a group member';
  end if;
  if v_state not in ('draft','pending') or (v_preference_deadline is not null and v_preference_deadline <= pg_catalog.now()) then
    raise exception using errcode = '23514', message = 'Members can leave only before preferences are locked';
  end if;
  delete from public.group_members where group_id=p_group_id and student_user_id=p_student_user_id;
  if not exists (select 1 from public.group_members where group_id=p_group_id) then
    delete from public.groups where id=p_group_id;
  elsif v_state = 'pending' then
    update public.groups set state='draft', confirmed_at=null, updated_at=pg_catalog.now() where id=p_group_id;
  end if;
end;
$$;

create or replace function public.delete_student_group(p_group_id uuid, p_student_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_session_id uuid;
  v_creator uuid;
  v_state public.group_state;
  v_status public.session_status;
  v_group_deadline timestamptz;
  v_preference_deadline timestamptz;
begin
  select session_id into v_session_id from public.groups where id=p_group_id;
  if not found then raise exception using errcode = 'P0002', message = 'Group not found'; end if;
  select status, group_deadline, preference_deadline into v_status, v_group_deadline, v_preference_deadline
    from public.academic_sessions where id=v_session_id for update;
  select created_by, state into v_creator, v_state from public.groups where id=p_group_id for update;
  if v_creator <> p_student_user_id then raise exception using errcode = '42501', message = 'Only the group creator can delete it'; end if;
  if v_state <> 'draft' then raise exception using errcode = '23514', message = 'Only a draft group can be deleted'; end if;
  if v_status <> 'open' or (v_group_deadline is not null and v_group_deadline <= pg_catalog.now()) or (v_preference_deadline is not null and v_preference_deadline <= pg_catalog.now()) then
    raise exception using errcode = '23514', message = 'Group formation is closed';
  end if;
  delete from public.groups where id=p_group_id;
end;
$$;

-- Accepting is a single transaction. Session locking serializes acceptances and
-- cancellation, while the membership constraint protects against other writers.
create or replace function public.accept_group_invitation(p_invitation_id uuid, p_student_user_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_invitation public.invitations%rowtype;
  v_session_id uuid;
  v_deadline timestamptz;
  v_preference_deadline timestamptz;
  v_status public.session_status;
  v_state public.group_state;
begin
  select g.session_id into v_session_id from public.invitations i join public.groups g on g.id=i.group_id where i.id=p_invitation_id;
  if not found then raise exception using errcode = 'P0002', message = 'Invitation not found'; end if;
  -- Always lock session before invitation rows. Competing acceptances can then
  -- cancel each other without taking invitation locks in opposite order.
  select group_deadline, preference_deadline, status into v_deadline, v_preference_deadline, v_status
    from public.academic_sessions where id=v_session_id for update;
  select * into v_invitation from public.invitations where id=p_invitation_id for update;
  select state into v_state from public.groups where id=v_invitation.group_id for update;
  if v_invitation.invitee_user_id <> p_student_user_id then raise exception using errcode = '42501', message = 'Invitation belongs to another student'; end if;
  if v_invitation.status <> 'pending' then raise exception using errcode = '23514', message = 'Invitation is no longer pending'; end if;
  if v_status <> 'open' or v_state <> 'draft' or (v_deadline is not null and v_deadline <= pg_catalog.now()) or (v_preference_deadline is not null and v_preference_deadline <= pg_catalog.now()) then
    update public.invitations set status='expired', responded_at=pg_catalog.now() where id=p_invitation_id;
    return null;
  end if;
  insert into public.group_members(group_id, session_id, student_user_id) values (v_invitation.group_id, v_session_id, p_student_user_id);
  update public.invitations set status='accepted', responded_at=pg_catalog.now() where id=p_invitation_id;
  update public.invitations i set status='cancelled', responded_at=pg_catalog.now()
    from public.groups g where i.group_id=g.id and g.session_id=v_session_id
      and i.invitee_user_id=p_student_user_id and i.status='pending' and i.id<>p_invitation_id;
  return v_invitation.group_id;
end;
$$;

alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.invitations enable row level security;
revoke all on public.groups, public.group_members, public.invitations from anon, authenticated;
grant select on public.groups, public.group_members, public.invitations to authenticated;
create policy groups_read on public.groups for select to authenticated using (
  private.can_read_session(session_id)
);
create policy group_members_read on public.group_members for select to authenticated using (
  student_user_id=(select auth.uid()) or private.can_read_session(session_id)
);
create policy invitations_read on public.invitations for select to authenticated using (
  invitee_user_id=(select auth.uid()) or exists (
    select 1 from public.groups g join public.academic_sessions s on s.id=g.session_id
     where g.id=public.invitations.group_id and (private.has_department_role(s.department_id,array['chairman','super_admin']::public.app_role[])
       or exists (select 1 from public.group_members gm where gm.group_id=g.id and gm.student_user_id=(select auth.uid())))
  )
);
revoke execute on function private.enforce_group_membership() from public, anon, authenticated;
revoke execute on function private.enforce_group_invitation() from public, anon, authenticated;
revoke execute on function public.create_student_group(uuid, text, uuid) from public, anon, authenticated;
grant execute on function public.create_student_group(uuid, text, uuid) to service_role;
revoke execute on function public.chairman_change_group_member(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.chairman_change_group_member(uuid, uuid, text) to service_role;
revoke execute on function public.confirm_student_group(uuid, uuid) from public, anon, authenticated;
grant execute on function public.confirm_student_group(uuid, uuid) to service_role;
revoke execute on function public.leave_student_group(uuid, uuid) from public, anon, authenticated;
grant execute on function public.leave_student_group(uuid, uuid) to service_role;
revoke execute on function public.delete_student_group(uuid, uuid) from public, anon, authenticated;
grant execute on function public.delete_student_group(uuid, uuid) to service_role;
revoke execute on function public.accept_group_invitation(uuid, uuid) from public, anon, authenticated;
grant execute on function public.accept_group_invitation(uuid, uuid) to service_role;
