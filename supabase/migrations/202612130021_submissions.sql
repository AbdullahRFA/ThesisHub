create type public.submission_status as enum ('submitted','revision_requested','approved');

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  version integer not null check (version > 0),
  upload_file_id uuid not null unique references public.upload_files(id) on delete restrict,
  submitted_by uuid not null references public.profiles(user_id),
  submitted_at timestamptz not null default pg_catalog.clock_timestamp(),
  is_late boolean not null,
  status public.submission_status not null default 'submitted',
  feedback text,
  reviewed_by uuid references public.profiles(user_id),
  reviewed_at timestamptz,
  demo_video_url text check (demo_video_url is null or (length(demo_video_url)<=2048 and demo_video_url ~ '^https?://')),
  unique(task_id,version),
  check ((status='submitted' and reviewed_by is null and reviewed_at is null) or (status<>'submitted' and reviewed_by is not null and reviewed_at is not null))
);
create index submissions_task_version_idx on public.submissions(task_id,version desc);
alter table public.submissions enable row level security;
revoke all on public.submissions from public,anon,authenticated,service_role;
grant select on public.submissions to authenticated,service_role;
grant insert,update on public.submissions to service_role;
create policy submissions_group_read on public.submissions for select to authenticated using (
 exists(select 1 from public.tasks t where t.id=task_id and (
   exists(select 1 from public.group_members gm where gm.group_id=t.group_id and gm.student_user_id=(select auth.uid()))
   or private.is_group_supervisor(t.group_id)
   or exists(select 1 from public.groups g join public.academic_sessions s on s.id=g.session_id where g.id=t.group_id and private.has_department_role(s.department_id,array['chairman','super_admin']::public.app_role[]))
 ))
);

create or replace function public.create_submission(p_task_id uuid,p_file_id uuid,p_actor_id uuid,p_demo_video_url text default null)
returns public.submissions language plpgsql security definer set search_path = '' as $$
declare v_task public.tasks%rowtype; v_file public.upload_files%rowtype; v_row public.submissions%rowtype; v_version integer;
begin
 select * into v_task from public.tasks where id=p_task_id for update;
 if not found or v_task.status='cancelled' then raise exception using errcode='P0002',message='Task unavailable'; end if;
 if not exists(select 1 from public.group_members where group_id=v_task.group_id and student_user_id=p_actor_id) then raise exception using errcode='42501',message='Group membership required'; end if;
 select * into v_file from public.upload_files where id=p_file_id and owner_id=p_actor_id and purpose='submission' and scan_status in ('pending_scan','clean');
 if not found then raise exception using errcode='23514',message='Completed submission upload required'; end if;
 select coalesce(max(version),0)+1 into v_version from public.submissions where task_id=p_task_id;
 insert into public.submissions(task_id,version,upload_file_id,submitted_by,is_late,demo_video_url)
 values(p_task_id,v_version,p_file_id,p_actor_id,v_task.deadline is not null and pg_catalog.clock_timestamp()>v_task.deadline,p_demo_video_url) returning * into v_row;
 update public.tasks set has_submissions=true,updated_at=pg_catalog.clock_timestamp() where id=p_task_id;
 return v_row;
end $$;
revoke execute on function public.create_submission(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.create_submission(uuid,uuid,uuid,text) to service_role;

create or replace function public.review_submission(p_submission_id uuid,p_actor_id uuid,p_status public.submission_status,p_feedback text)
returns public.submissions language plpgsql security definer set search_path = '' as $$
declare v_row public.submissions%rowtype; v_group uuid;
begin
 select s.* into v_row from public.submissions s join public.tasks t on t.id=s.task_id where s.id=p_submission_id for update of s;
 if not found then raise exception using errcode='P0002',message='Submission unavailable'; end if;
 select group_id into v_group from public.tasks where id=v_row.task_id;
 if not private.is_group_supervisor(v_group,p_actor_id) then raise exception using errcode='42501',message='Assigned supervisor required'; end if;
 update public.submissions set status=p_status,feedback=p_feedback,reviewed_by=p_actor_id,reviewed_at=pg_catalog.clock_timestamp() where id=p_submission_id returning * into v_row;
 if p_status='approved' then update public.tasks set status='approved',updated_at=pg_catalog.clock_timestamp() where id=v_row.task_id and status='open'; end if;
 if p_status='revision_requested' then update public.tasks set status='open',updated_at=pg_catalog.clock_timestamp() where id=v_row.task_id and status='approved'; end if;
 return v_row;
end $$;
revoke execute on function public.review_submission(uuid,uuid,public.submission_status,text) from public,anon,authenticated;
grant execute on function public.review_submission(uuid,uuid,public.submission_status,text) to service_role;
