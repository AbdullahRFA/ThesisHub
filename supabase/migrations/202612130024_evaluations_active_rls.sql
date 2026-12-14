drop policy evaluator_assignments_authorized_read on public.evaluator_assignments;
create policy evaluator_assignments_authorized_read on public.evaluator_assignments for select to authenticated using (
  private.is_active_user() and exists (
    select 1 from public.academic_sessions s
    where s.id = evaluator_assignments.session_id
      and (
        private.has_department_role(s.department_id, array['chairman','super_admin']::public.app_role[])
        or evaluator_user_id = (select auth.uid())
        or exists (
          select 1 from public.allocations a join public.allocation_runs r on r.id = a.run_id
          where a.group_id = evaluator_assignments.group_id and a.teacher_user_id = (select auth.uid()) and r.status = 'published'
        )
      )
  )
);

drop policy evaluations_authorized_read on public.evaluations;
create policy evaluations_authorized_read on public.evaluations for select to authenticated using (
  private.is_active_user() and exists (
    select 1 from public.academic_sessions s
    where s.id = evaluations.session_id
      and (
        private.has_department_role(s.department_id, array['chairman','super_admin']::public.app_role[])
        or exists (
          select 1 from public.evaluator_assignments ea
          where ea.id = evaluations.assignment_id and ea.evaluator_user_id = (select auth.uid())
        )
        or (
          evaluations.status in ('published','amended')
          and exists (select 1 from public.group_members gm where gm.group_id = evaluations.group_id and gm.student_user_id = (select auth.uid()))
          and (evaluations.student_user_id is null or evaluations.student_user_id = (select auth.uid()))
        )
      )
  )
);
