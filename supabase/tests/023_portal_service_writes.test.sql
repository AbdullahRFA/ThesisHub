begin;
select plan(2);

select ok(has_table_privilege('service_role', 'public.academic_sessions', 'INSERT'), 'service role can create portals after server-side authorization');
select ok(has_table_privilege('service_role', 'public.academic_sessions', 'UPDATE'), 'service role can update portals after server-side authorization');

select * from finish();
rollback;
