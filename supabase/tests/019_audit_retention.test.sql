begin;
select plan(2);
\ir helpers/roles.psql
select test_helpers.create_user('58100000-0000-4000-8000-000000000001','audit-record@example.test');
insert into public.departments(id,name,code) values ('68100000-0000-4000-8000-000000000001','Audit Record','AUDR');
select lives_ok(
  $$ insert into public.audit_logs(department_id,actor_id,action,record_type,record_id)
     values ('68100000-0000-4000-8000-000000000001','58100000-0000-4000-8000-000000000001','test.compound_record','session_member','79100000-0000-4000-8000-000000000001:member') $$,
  'audit log accepts compound record identifiers'
);
select is((select record_id from public.audit_logs where action='test.compound_record'),'79100000-0000-4000-8000-000000000001:member','compound identifier is preserved');
select * from finish();
rollback;
