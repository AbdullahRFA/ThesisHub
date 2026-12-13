begin;
\ir helpers/roles.psql
select plan(4);
select test_helpers.create_user('e1500000-0000-4000-8000-000000000001','sub-student-a@example.test');
select test_helpers.create_user('e1500000-0000-4000-8000-000000000002','sub-student-b@example.test');
select test_helpers.create_user('e1500000-0000-4000-8000-000000000003','sub-teacher@example.test');
select test_helpers.create_user('e1500000-0000-4000-8000-000000000004','sub-chair@example.test');
insert into public.departments(id,name,code) values ('e1500000-0000-4000-8000-000000000005','Submission Department','SUB');
set local role service_role;
insert into public.user_roles(user_id,role,department_id) values
 ('e1500000-0000-4000-8000-000000000001','student','e1500000-0000-4000-8000-000000000005'),
 ('e1500000-0000-4000-8000-000000000002','student','e1500000-0000-4000-8000-000000000005'),
 ('e1500000-0000-4000-8000-000000000003','teacher','e1500000-0000-4000-8000-000000000005'),
 ('e1500000-0000-4000-8000-000000000004','chairman','e1500000-0000-4000-8000-000000000005');
insert into public.academic_sessions(id,department_id,batch,name,created_by,status) values ('e1500000-0000-4000-8000-000000000006','e1500000-0000-4000-8000-000000000005','2026','Submissions','e1500000-0000-4000-8000-000000000004','open');
insert into public.session_members(session_id,student_user_id,status,matched_batch,reviewed_by,reviewed_at) values
 ('e1500000-0000-4000-8000-000000000006','e1500000-0000-4000-8000-000000000001','active',true,'e1500000-0000-4000-8000-000000000004',now()),
 ('e1500000-0000-4000-8000-000000000006','e1500000-0000-4000-8000-000000000002','active',true,'e1500000-0000-4000-8000-000000000004',now());
select public.create_student_group('e1500000-0000-4000-8000-000000000006','Group A','e1500000-0000-4000-8000-000000000001') as group_a \gset
select public.confirm_student_group(:'group_a','e1500000-0000-4000-8000-000000000001');
select public.create_student_group('e1500000-0000-4000-8000-000000000006','Group B','e1500000-0000-4000-8000-000000000002') as group_b \gset
select public.confirm_student_group(:'group_b','e1500000-0000-4000-8000-000000000002');
insert into public.tasks(id,group_id,title,stage,weight,created_by) values
 ('e1500000-0000-4000-8000-000000000007',:'group_a','Task A','proposal',50,'e1500000-0000-4000-8000-000000000003'),
 ('e1500000-0000-4000-8000-000000000008',:'group_b','Task B','proposal',50,'e1500000-0000-4000-8000-000000000003');
insert into public.upload_files(id,owner_id,department_id,purpose,object_path,original_name,content_type,size_bytes,scan_status) values
 ('e1500000-0000-4000-8000-000000000009','e1500000-0000-4000-8000-000000000002','e1500000-0000-4000-8000-000000000005','submission','e1500000-0000-4000-8000-000000000002/file','work.pdf','application/pdf',100,'pending_scan');
insert into public.submissions(id,task_id,version,upload_file_id,submitted_by,is_late) values
 ('e1500000-0000-4000-8000-000000000010','e1500000-0000-4000-8000-000000000008',1,'e1500000-0000-4000-8000-000000000009','e1500000-0000-4000-8000-000000000002',false);
reset role;
set local role authenticated;
select test_helpers.assume_user('e1500000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.submissions),0,'another group cannot read a submission');
select throws_ok($$insert into public.submissions(task_id,version,upload_file_id,submitted_by,is_late) values ('e1500000-0000-4000-8000-000000000008',2,'e1500000-0000-4000-8000-000000000009','e1500000-0000-4000-8000-000000000001',false)$$,'42501',null,'students cannot write submission records directly');
select test_helpers.assume_user('e1500000-0000-4000-8000-000000000002');
select is((select count(*)::integer from public.submissions),1,'group member can read its submission');
reset role;
set local role service_role;
select is((select count(*)::integer from public.submissions where task_id='e1500000-0000-4000-8000-000000000008' and version=1),1,'submission version is stored');
select * from finish();
rollback;
