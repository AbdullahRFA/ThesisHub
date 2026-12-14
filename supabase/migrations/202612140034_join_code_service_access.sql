-- Join-code APIs enforce role and department scope on the server, then use
-- the server-only service client to issue, return and revoke codes.
grant select, insert, update on public.session_join_codes to service_role;
