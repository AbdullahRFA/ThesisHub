begin;
select plan(5);

select ok(has_table_privilege('service_role', 'public.academic_sessions', 'SELECT'), 'service role can read portal rows for server-authorized dashboard queries');
select ok(has_table_privilege('service_role', 'public.teacher_sessions', 'SELECT'), 'service role can read portal teacher capacity for dashboards');
select ok(has_table_privilege('service_role', 'public.session_members', 'SELECT'), 'service role can read member portal membership for dashboards');
select ok(has_table_privilege('service_role', 'public.groups', 'SELECT'), 'service role can read group summaries for dashboards');
select ok(has_table_privilege('service_role', 'public.group_members', 'SELECT'), 'service role can read group membership for dashboards');

select * from finish();
rollback;
