begin;
\ir ../test_helpers/roles.sql
select plan(8);

select test_helpers.create_user('80000000-0000-4000-8000-000000000001', 'multi-role@example.test');
select test_helpers.create_user('80000000-0000-4000-8000-000000000002', 'super-admin@example.test');
select test_helpers.create_user('80000000-0000-4000-8000-000000000003', 'ordinary-student@example.test');

insert into public.departments (id, name, code)
values
  ('90000000-0000-4000-8000-000000000001', 'Shared Department A', 'SHRA'),
  ('90000000-0000-4000-8000-000000000002', 'Separate Department B', 'SEPB');

insert into public.user_roles (user_id, role, department_id)
values
  ('80000000-0000-4000-8000-000000000001', 'teacher', '90000000-0000-4000-8000-000000000001'),
  ('80000000-0000-4000-8000-000000000001', 'chairman', '90000000-0000-4000-8000-000000000001'),
  ('80000000-0000-4000-8000-000000000002', 'super_admin', null),
  ('80000000-0000-4000-8000-000000000003', 'student', '90000000-0000-4000-8000-000000000001');

set local role authenticated;
select test_helpers.assume_user('80000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.departments), 1, 'person with two roles sees their one department');
select is((select count(*)::integer from public.user_roles where user_id = auth.uid()), 2, 'person can hold teacher and chairman roles together');

select test_helpers.assume_user('80000000-0000-4000-8000-000000000003');
select is((select count(*)::integer from public.departments), 1, 'student sees the department they joined');
select is((select count(*)::integer from public.user_roles), 1, 'student sees only their own role assignment');
select is((select count(*)::integer from public.profiles), 1, 'student cannot read other profiles in their department');

select test_helpers.assume_user('80000000-0000-4000-8000-000000000002');
select is((select count(*)::integer from public.departments), 2, 'super admin reads departments across the system');
select is((select count(*)::integer from public.user_roles), 4, 'super admin reads roles across departments');
select is((select count(*)::integer from public.profiles), 3, 'super admin can manage all profiles');

reset role;
select * from finish();
rollback;
