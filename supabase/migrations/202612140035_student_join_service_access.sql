-- Student portal-join APIs enforce authentication and portal state on the
-- server, then use the server-only service client to match and record members.
grant select on public.student_records to service_role;
grant select, insert, update on public.session_members to service_role;
