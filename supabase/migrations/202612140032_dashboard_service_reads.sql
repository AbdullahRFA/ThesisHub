-- Role dashboards use the server-only service client and apply actor/session
-- filters in their queries after checking the signed-in role. RLS remains
-- enabled for client roles; service_role bypasses RLS by design.
grant select on public.academic_sessions,
  public.teacher_sessions,
  public.session_members,
  public.groups,
  public.group_members
to service_role;
