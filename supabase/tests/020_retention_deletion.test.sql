begin;
select plan(9);
\ir helpers/roles.psql

select test_helpers.create_user('59000000-0000-4000-8000-000000000001', 'retention@example.test');
insert into public.departments(id,name,code) values ('69000000-0000-4000-8000-000000000001','Retention Department','RETN');
insert into public.user_roles(user_id,role,department_id) values
 ('59000000-0000-4000-8000-000000000001','chairman','69000000-0000-4000-8000-000000000001');
insert into public.academic_sessions(id,department_id,batch,name,status,created_by) values
 ('79000000-0000-4000-8000-000000000001','69000000-0000-4000-8000-000000000001','A','Retain A','open','59000000-0000-4000-8000-000000000001'),
 ('79000000-0000-4000-8000-000000000002','69000000-0000-4000-8000-000000000001','B','Retain B','open','59000000-0000-4000-8000-000000000001');
insert into public.groups(id,session_id,name,created_by) values
 ('89000000-0000-4000-8000-000000000001','79000000-0000-4000-8000-000000000001','Group A','59000000-0000-4000-8000-000000000001'),
 ('89000000-0000-4000-8000-000000000002','79000000-0000-4000-8000-000000000002','Group B','59000000-0000-4000-8000-000000000001');
insert into public.tasks(id,group_id,title,stage,weight,created_by) values
 ('99000000-0000-4000-8000-000000000001','89000000-0000-4000-8000-000000000001','Task A','proposal',100,'59000000-0000-4000-8000-000000000001'),
 ('99000000-0000-4000-8000-000000000002','89000000-0000-4000-8000-000000000002','Task B','proposal',100,'59000000-0000-4000-8000-000000000001');
insert into public.upload_files(id,owner_id,department_id,session_id,purpose,object_path,original_name,content_type,size_bytes)
values ('a9000000-0000-4000-8000-000000000001','59000000-0000-4000-8000-000000000001','69000000-0000-4000-8000-000000000001','79000000-0000-4000-8000-000000000001','task_attachment','59000000-0000-4000-8000-000000000001/a','a.pdf','application/pdf',1),
       ('a9000000-0000-4000-8000-000000000002','59000000-0000-4000-8000-000000000001','69000000-0000-4000-8000-000000000001','79000000-0000-4000-8000-000000000002','task_attachment','59000000-0000-4000-8000-000000000001/b','b.pdf','application/pdf',1);
insert into public.task_attachments(task_id,upload_file_id) values
 ('99000000-0000-4000-8000-000000000001','a9000000-0000-4000-8000-000000000001'),
 ('99000000-0000-4000-8000-000000000002','a9000000-0000-4000-8000-000000000002');
insert into public.notifications(department_id,recipient_id,event,data)
values ('69000000-0000-4000-8000-000000000001','59000000-0000-4000-8000-000000000001','portal.retention_approaching','{"sessionId":"79000000-0000-4000-8000-000000000001"}'),
       ('69000000-0000-4000-8000-000000000001','59000000-0000-4000-8000-000000000001','portal.retention_approaching','{"sessionId":"79000000-0000-4000-8000-000000000002"}');
insert into public.retention_deletion_jobs(session_id,department_id,requested_by,object_paths,next_path_index)
values ('79000000-0000-4000-8000-000000000001','69000000-0000-4000-8000-000000000001','59000000-0000-4000-8000-000000000001','[]',0);

set local role service_role;
select lives_ok($$select public.complete_retention_deletion('79000000-0000-4000-8000-000000000001','59000000-0000-4000-8000-000000000001')$$, 'completed deletion removes the selected portal data');
reset role;
select is((select status::text from public.academic_sessions where id='79000000-0000-4000-8000-000000000001'),'data_deleted','target portal is retained as a tombstone');
select is((select count(*)::integer from public.groups where session_id='79000000-0000-4000-8000-000000000001'),0,'target groups are deleted');
select is((select count(*)::integer from public.upload_files where session_id='79000000-0000-4000-8000-000000000001'),0,'target file metadata is deleted');
select is((select count(*)::integer from public.groups where session_id='79000000-0000-4000-8000-000000000002'),1,'other portal groups remain unchanged');
select is((select count(*)::integer from public.upload_files where session_id='79000000-0000-4000-8000-000000000002'),1,'other portal files remain unchanged');
select is((select count(*)::integer from public.notifications where data->>'sessionId'='79000000-0000-4000-8000-000000000001'),0,'target portal notifications are deleted');
select is((select count(*)::integer from public.notifications where data->>'sessionId'='79000000-0000-4000-8000-000000000002'),1,'other portal notifications remain unchanged');
select is((select count(*)::integer from public.audit_logs where record_id='79000000-0000-4000-8000-000000000001' and action='retention.data_deleted'),1,'deletion audit entry is retained');
select * from finish();
rollback;
