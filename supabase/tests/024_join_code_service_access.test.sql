begin;
select plan(3);

select ok(has_table_privilege('service_role', 'public.session_join_codes', 'SELECT'), 'service role can read join codes for server-authorized API operations');
select ok(has_table_privilege('service_role', 'public.session_join_codes', 'INSERT'), 'service role can issue join codes after server-side authorization');
select ok(has_table_privilege('service_role', 'public.session_join_codes', 'UPDATE'), 'service role can revoke join codes after server-side authorization');

select * from finish();
rollback;
