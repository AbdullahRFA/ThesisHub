begin;
select plan(10);

insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('10000000-0000-4000-8000-000000000001', 'chair-a@example.test', '', now(), '{}', '{"full_name":"Chair A"}', 'authenticated', 'authenticated'),
  ('10000000-0000-4000-8000-000000000002', 'student-a@example.test', '', now(), '{}', '{"full_name":"Student A"}', 'authenticated', 'authenticated'),
  ('10000000-0000-4000-8000-000000000003', 'chair-b@example.test', '', now(), '{}', '{"full_name":"Chair B"}', 'authenticated', 'authenticated');

insert into public.departments (id, name, code)
values
  ('20000000-0000-4000-8000-000000000001', 'Department A', 'DEPTA'),
  ('20000000-0000-4000-8000-000000000002', 'Department B', 'DEPTB');

insert into public.user_roles (user_id, role, department_id)
values
  ('10000000-0000-4000-8000-000000000001', 'chairman', '20000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000002', 'student', '20000000-0000-4000-8000-000000000001'),
  ('10000000-0000-4000-8000-000000000003', 'chairman', '20000000-0000-4000-8000-000000000002');

set local role authenticated;
set local request.jwt.claim.sub = '10000000-0000-4000-8000-000000000001';

select is((select count(*)::integer from public.departments), 1, 'chairman reads only own department');
select is((select count(*)::integer from public.profiles), 2, 'chairman reads profiles in own department');
select is((select count(*)::integer from public.user_roles), 2, 'chairman reads roles in own department');
select is((select count(*)::integer from public.profiles where user_id = '10000000-0000-4000-8000-000000000003'), 0, 'chairman cannot read another department profile');
select throws_ok(
  $$insert into public.departments (name, code) values ('Forbidden', 'FORBID')$$,
  '42501', null, 'authenticated user cannot create departments'
);
select throws_ok(
  $$insert into public.user_roles (user_id, role, department_id) values ('10000000-0000-4000-8000-000000000001', 'super_admin', null)$$,
  '42501', null, 'authenticated user cannot grant roles'
);
select throws_ok(
  $$update public.departments set name = 'Changed' where id = '20000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'authenticated user cannot change departments'
);
select throws_ok(
  $$update public.user_roles set role = 'super_admin' where user_id = '10000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'authenticated user cannot change roles'
);
select lives_ok(
  $$update public.profiles set full_name = 'Updated Name' where user_id = '10000000-0000-4000-8000-000000000001'$$,
  'user can edit own profile'
);
select throws_ok(
  $$update public.profiles set active = false where user_id = '10000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'user cannot deactivate profile'
);

reset role;
select * from finish();
rollback;
