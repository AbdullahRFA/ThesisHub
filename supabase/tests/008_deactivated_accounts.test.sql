begin;
\ir helpers/roles.psql
select plan(5);

select test_helpers.create_user('a8000000-0000-4000-8000-000000000001', 'inactive@example.test');
insert into public.departments (id, name, code)
values ('a8000000-0000-4000-8000-000000000002', 'Inactive Test Department', 'INAC');
insert into public.user_roles (user_id, role, department_id)
values ('a8000000-0000-4000-8000-000000000001', 'student', 'a8000000-0000-4000-8000-000000000002');
insert into public.notifications (department_id, recipient_id, event)
values ('a8000000-0000-4000-8000-000000000002', 'a8000000-0000-4000-8000-000000000001', 'test');

set local role authenticated;
select test_helpers.assume_user('a8000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.profiles), 1, 'active user can read own profile');
reset role;

set local role service_role;
update public.profiles set active = false where user_id = 'a8000000-0000-4000-8000-000000000001';
reset role;

set local role authenticated;
select is((select count(*)::integer from public.profiles), 0, 'deactivated user cannot read own profile');
select is((select count(*)::integer from public.user_roles), 0, 'deactivated user cannot read role assignments');
select is((select count(*)::integer from public.departments), 0, 'deactivated user cannot access department data');
select is((select count(*)::integer from public.notifications), 0, 'deactivated user cannot read notifications');

reset role;
select * from finish();
rollback;
