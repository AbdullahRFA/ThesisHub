-- Portal APIs validate actor roles and department scope before using the
-- server-only service client. Grant the table writes needed by those routes.
grant insert, update on public.academic_sessions to service_role;
