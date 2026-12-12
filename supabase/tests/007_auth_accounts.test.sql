begin;
\ir helpers/roles.psql
select plan(6);

select test_helpers.create_user('a7000000-0000-4000-8000-000000000001', 'auth-student@example.test');

select is(
  (select count(*)::integer from public.user_roles where user_id = 'a7000000-0000-4000-8000-000000000001'),
  0,
  'new auth identities receive no role from client-controlled metadata'
);

insert into public.departments (id, name, code)
values ('a7000000-0000-4000-8000-000000000002', 'Auth Department', 'AUTH');

set local role service_role;
insert into public.user_roles (user_id, role, department_id)
values ('a7000000-0000-4000-8000-000000000001', 'student', null);
select is(
  (select count(*)::integer from public.user_roles where user_id = 'a7000000-0000-4000-8000-000000000001' and role = 'student' and department_id is null),
  1,
  'server can assign a global Student role before portal membership'
);
select throws_ok(
  $$insert into public.user_roles (user_id, role, department_id) values ('a7000000-0000-4000-8000-000000000001', 'teacher', null)$$,
  '23514', null, 'staff roles require a department'
);
insert into public.audit_logs (department_id, actor_id, action, record_type, record_id)
values (null, 'a7000000-0000-4000-8000-000000000001', 'auth.login', 'user', 'a7000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.audit_logs where department_id is null), 1, 'server can audit login without department context');
reset role;

set local role authenticated;
select test_helpers.assume_user('a7000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.user_roles), 1, 'Student can read only their own global role');
select throws_ok(
  $$insert into public.user_roles (user_id, role, department_id) values ('a7000000-0000-4000-8000-000000000001', 'super_admin', null)$$,
  '42501', null, 'authenticated users cannot assign themselves a role'
);

reset role;
select * from finish();
rollback;
