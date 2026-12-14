begin;
select plan(1);
select lives_ok(
  $$ insert into public.audit_logs(department_id,actor_id,action,record_type,record_id)
     select id, null, 'test.compound_record', 'session_member', id::text || ':member'
     from public.departments limit 1 $$,
  'audit log accepts compound record identifiers'
);
select * from finish();
rollback;
