begin;
\ir ../test_helpers/roles.sql
select plan(3);

select test_helpers.create_user('a0000000-0000-4000-8000-000000000001', 'server-write@example.test');

set local role authenticated;
select test_helpers.assume_user('a0000000-0000-4000-8000-000000000001');
select throws_ok(
  $$insert into public.departments (name, code) values ('Client Department', 'CLNT')$$,
  '42501', null, 'authenticated clients cannot create departments'
);
reset role;

set local role service_role;
select lives_ok(
  $$insert into public.departments (id, name, code) values ('b0000000-0000-4000-8000-000000000001', 'Server Department', 'SRVR')$$,
  'server role can create departments after its request authorization'
);
select lives_ok(
  $$insert into public.user_roles (user_id, role, department_id) values ('a0000000-0000-4000-8000-000000000001', 'chairman', 'b0000000-0000-4000-8000-000000000001')$$,
  'server role can assign a department role'
);

reset role;
select * from finish();
rollback;
