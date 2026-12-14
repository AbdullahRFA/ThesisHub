begin;
select plan(4);

select ok(has_table_privilege('service_role', 'public.student_records', 'SELECT'), 'service role can read the student batch record during server-authorized portal joining');
select ok(has_table_privilege('service_role', 'public.session_members', 'SELECT'), 'service role can check existing portal membership');
select ok(has_table_privilege('service_role', 'public.session_members', 'INSERT'), 'service role can add portal membership after server-side validation');
select ok(has_table_privilege('service_role', 'public.session_members', 'UPDATE'), 'service role can update an existing portal membership after server-side validation');

select * from finish();
rollback;
