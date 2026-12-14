begin;
select plan(5);
\ir helpers/roles.psql
select test_helpers.create_user('59100000-0000-4000-8000-000000000001','retention-scope@example.test');
insert into public.departments(id,name,code) values ('69100000-0000-4000-8000-000000000001','Retention Scope','RTSC');
insert into public.academic_sessions(id,department_id,batch,name,status,created_by,deletion_started_at) values
 ('79100000-0000-4000-8000-000000000001','69100000-0000-4000-8000-000000000001','A','Deleting portal','open','59100000-0000-4000-8000-000000000001',now()),
 ('79100000-0000-4000-8000-000000000002','69100000-0000-4000-8000-000000000001','B','Other portal','open','59100000-0000-4000-8000-000000000001',null);

select throws_ok(
 $$insert into public.groups(id,session_id,name,created_by) values ('89100000-0000-4000-8000-000000000001','79100000-0000-4000-8000-000000000001','Blocked group','59100000-0000-4000-8000-000000000001')$$,
 '55000', 'Portal retention deletion is in progress', 'new group writes are blocked for the deleting portal'
);
select lives_ok(
 $$insert into public.groups(id,session_id,name,created_by) values ('89100000-0000-4000-8000-000000000002','79100000-0000-4000-8000-000000000002','Allowed group','59100000-0000-4000-8000-000000000001')$$,
 'other portal group writes remain available'
);
select throws_ok(
 $$insert into public.upload_files(owner_id,department_id,session_id,purpose,object_path,original_name,content_type,size_bytes) values ('59100000-0000-4000-8000-000000000001','69100000-0000-4000-8000-000000000001','79100000-0000-4000-8000-000000000001','submission','59100000-0000-4000-8000-000000000001/a','a.pdf','application/pdf',1)$$,
 '55000', 'Portal retention deletion is in progress', 'new upload metadata is blocked for the deleting portal'
);
select lives_ok(
 $$insert into public.upload_files(owner_id,department_id,session_id,purpose,object_path,original_name,content_type,size_bytes) values ('59100000-0000-4000-8000-000000000001','69100000-0000-4000-8000-000000000001','79100000-0000-4000-8000-000000000002','submission','59100000-0000-4000-8000-000000000001/b','b.pdf','application/pdf',1)$$,
 'other portal uploads remain available'
);
select is((select count(*)::integer from public.groups where session_id='79100000-0000-4000-8000-000000000002'),1,'only the other portal group was added');
select * from finish();
rollback;
