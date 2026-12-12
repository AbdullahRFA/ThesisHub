begin;
\ir ../test_helpers/roles.sql
select plan(8);

select test_helpers.create_user('30000000-0000-4000-8000-000000000001', 'chair-audit-a@example.test');
select test_helpers.create_user('30000000-0000-4000-8000-000000000002', 'chair-audit-b@example.test');

insert into public.departments (id, name, code)
values
  ('40000000-0000-4000-8000-000000000001', 'Audit Department A', 'AUDA'),
  ('40000000-0000-4000-8000-000000000002', 'Audit Department B', 'AUDB');

insert into public.user_roles (user_id, role, department_id)
values
  ('30000000-0000-4000-8000-000000000001', 'chairman', '40000000-0000-4000-8000-000000000001'),
  ('30000000-0000-4000-8000-000000000002', 'chairman', '40000000-0000-4000-8000-000000000002');

insert into public.audit_logs (department_id, actor_id, action, record_type, new_value)
values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'portal.created', 'academic_session', '{"id":"session-a"}'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002', 'portal.created', 'academic_session', '{"id":"session-b"}');

set local role authenticated;
select test_helpers.assume_user('30000000-0000-4000-8000-000000000001');

select is((select count(*)::integer from public.audit_logs), 1, 'chairman reads only audit entries for own department');
select throws_ok(
  $$insert into public.audit_logs (department_id, actor_id, action, record_type) values ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', 'forged', 'profile')$$,
  '42501', null, 'authenticated user cannot append audit entries directly'
);
select throws_ok(
  $$update public.audit_logs set reason = 'tampered' where department_id = '40000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'authenticated user cannot edit audit entries'
);
select throws_ok(
  $$delete from public.audit_logs where department_id = '40000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'authenticated user cannot delete audit entries'
);

reset role;
set local role service_role;
select throws_ok(
  $$update public.audit_logs set reason = 'tampered' where department_id = '40000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'server API role has no update privilege'
);
select throws_ok(
  $$delete from public.audit_logs where department_id = '40000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'server API role has no delete privilege'
);

reset role;
select throws_ok(
  $$update public.audit_logs set reason = 'tampered' where department_id = '40000000-0000-4000-8000-000000000001'$$,
  '55000', 'audit entries are append-only', 'table owner is blocked from mutating audit entries'
);
select throws_ok(
  $$delete from public.audit_logs where department_id = '40000000-0000-4000-8000-000000000001'$$,
  '55000', 'audit entries are append-only', 'table owner is blocked from deleting audit entries'
);

select * from finish();
rollback;
