create or replace function public.save_evaluation_mark(
  p_group_id uuid,
  p_criterion text,
  p_actor_id uuid,
  p_student_user_id uuid,
  p_mark numeric,
  p_feedback text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_group public.groups%rowtype;
  v_session public.academic_sessions%rowtype;
  v_assignment public.evaluator_assignments%rowtype;
  v_old public.evaluations%rowtype;
  v_saved public.evaluations%rowtype;
  v_max numeric;
  v_has_old boolean := false;
  v_student uuid;
  v_scores jsonb;
  v_total numeric;
  v_old_result jsonb;
begin
  select * into v_group from public.groups where id=p_group_id;
  if not found then raise exception using errcode = 'P0002', message = 'Group not found'; end if;
  select * into v_session from public.academic_sessions where id=v_group.session_id for update;
  select * into v_group from public.groups where id=p_group_id for update;
  if not exists(select 1 from public.user_roles ur where ur.user_id=p_actor_id and ur.role='teacher' and ur.department_id=v_session.department_id) then
    raise exception using errcode = '42501', message = 'Teacher permission required';
  end if;
  select * into v_assignment from public.evaluator_assignments ea
    where ea.group_id=p_group_id and ea.criterion=p_criterion and ea.evaluator_user_id=p_actor_id;
  if not found then raise exception using errcode = '42501', message = 'Teacher is not appointed for this criterion'; end if;
  select (item->>'marks')::numeric into v_max from pg_catalog.jsonb_array_elements(v_session.rubric) item where item->>'name'=p_criterion;
  if v_max is null then raise exception using errcode = '22023', message = 'Criterion is not part of the portal rubric'; end if;
  if p_mark is null or p_mark < 0 or p_mark > v_max then raise exception using errcode = '22023', message = 'Mark is outside the criterion range'; end if;
  if v_session.marking_mode='group' and p_student_user_id is not null then raise exception using errcode = '22023', message = 'Group marking uses one shared mark'; end if;
  if v_session.marking_mode='individual' and p_student_user_id is null then raise exception using errcode = '22023', message = 'Individual marking requires a group member'; end if;
  if p_student_user_id is not null and not exists(select 1 from public.group_members gm where gm.group_id=p_group_id and gm.student_user_id=p_student_user_id) then
    raise exception using errcode = 'P0002', message = 'Student is not a member of this group';
  end if;
  select * into v_old from public.evaluations e where e.assignment_id=v_assignment.id and e.student_user_id is not distinct from p_student_user_id for update;
  v_has_old := found;
  if v_has_old and v_old.status <> 'draft' then
    if p_reason is null or pg_catalog.length(pg_catalog.btrim(p_reason))=0 or pg_catalog.length(p_reason)>1000 then
      raise exception using errcode = '22023', message = 'A reason is required to amend a published mark';
    end if;
    update public.evaluations set mark=p_mark,feedback=p_feedback,status='amended',updated_at=pg_catalog.now()
      where id=v_old.id returning * into v_saved;
    if v_session.marking_mode='group' then
      for v_student in select gm.student_user_id from public.group_members gm where gm.group_id=p_group_id loop
        select pg_catalog.jsonb_object_agg(scores.criterion,scores.average),pg_catalog.sum(scores.average)
          into v_scores,v_total from (
            select ea.criterion,pg_catalog.avg(e.mark) average from public.evaluator_assignments ea
            join public.evaluations e on e.assignment_id=ea.id
            where ea.group_id=p_group_id and e.student_user_id is null and e.status in ('published','amended') group by ea.criterion
          ) scores;
        select pg_catalog.to_jsonb(er) into v_old_result from public.evaluation_results er where er.group_id=p_group_id and er.student_user_id=v_student for update;
        if v_old_result is null then raise exception using errcode = '23514', message = 'Published result is missing'; end if;
        update public.evaluation_results set criterion_averages=v_scores,total=v_total,status='amended',updated_at=pg_catalog.now()
          where group_id=p_group_id and student_user_id=v_student;
        insert into public.notifications(department_id,recipient_id,event,data,email_status,email_queued_at)
          values(v_session.department_id,v_student,'evaluation.mark_amended',pg_catalog.jsonb_build_object('groupId',p_group_id,'criterion',p_criterion),'pending',pg_catalog.now());
      end loop;
    else
      v_student := p_student_user_id;
      select pg_catalog.jsonb_object_agg(scores.criterion,scores.average),pg_catalog.sum(scores.average)
        into v_scores,v_total from (
          select ea.criterion,pg_catalog.avg(e.mark) average from public.evaluator_assignments ea
          join public.evaluations e on e.assignment_id=ea.id
          where ea.group_id=p_group_id and e.student_user_id=v_student and e.status in ('published','amended') group by ea.criterion
        ) scores;
      select pg_catalog.to_jsonb(er) into v_old_result from public.evaluation_results er where er.group_id=p_group_id and er.student_user_id=v_student for update;
      if v_old_result is null then raise exception using errcode = '23514', message = 'Published result is missing'; end if;
      update public.evaluation_results set criterion_averages=v_scores,total=v_total,status='amended',updated_at=pg_catalog.now()
        where group_id=p_group_id and student_user_id=v_student;
      insert into public.notifications(department_id,recipient_id,event,data,email_status,email_queued_at)
        values(v_session.department_id,v_student,'evaluation.mark_amended',pg_catalog.jsonb_build_object('groupId',p_group_id,'criterion',p_criterion),'pending',pg_catalog.now());
    end if;
  else
    if v_has_old then
      update public.evaluations set mark=p_mark,feedback=p_feedback,updated_at=pg_catalog.now() where id=v_old.id returning * into v_saved;
    else
      insert into public.evaluations(assignment_id,group_id,session_id,criterion,student_user_id,mark,feedback)
        values(v_assignment.id,p_group_id,v_group.session_id,p_criterion,p_student_user_id,p_mark,p_feedback) returning * into v_saved;
    end if;
  end if;
  insert into public.audit_logs(department_id,actor_id,action,record_type,record_id,old_value,new_value,reason)
    values(v_session.department_id,p_actor_id,
      case when v_has_old and v_old.status<>'draft' then 'evaluation.mark_amended' when v_has_old then 'evaluation.mark_draft_updated' else 'evaluation.mark_draft_saved' end,
      'evaluation',v_saved.id::text,
      case when v_has_old then pg_catalog.jsonb_build_object('mark',v_old.mark,'feedback',v_old.feedback,'status',v_old.status) else null end,
      pg_catalog.jsonb_build_object('mark',v_saved.mark,'feedback',v_saved.feedback,'status',v_saved.status),
      case when v_has_old and v_old.status<>'draft' then p_reason else null end);
  return pg_catalog.to_jsonb(v_saved);
end;
$$;

revoke all on function public.save_evaluation_mark(uuid,text,uuid,uuid,numeric,text,text) from public, anon, authenticated;
grant execute on function public.save_evaluation_mark(uuid,text,uuid,uuid,numeric,text,text) to service_role;
