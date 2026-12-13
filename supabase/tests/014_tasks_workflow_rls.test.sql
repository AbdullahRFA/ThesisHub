begin;
\ir helpers/roles.psql
select plan(10);
select test_helpers.create_user('e1000000-0000-4000-8000-000000000001','task-student@example.test');
select test_helpers.create_user('e1000000-0000-4000-8000-000000000002','task-teacher@example.test');
select test_helpers.create_user('e1000000-0000-4000-8000-000000000003','task-chair@example.test');
insert into public.departments(id,name,code) values ('e1000000-0000-4000-8000-000000000004','Task Department','TASK');
set local role service_role;
insert into public.user_roles(user_id,role,department_id) values
 ('e1000000-0000-4000-8000-000000000001','student','e1000000-0000-4000-8000-000000000004'),
 ('e1000000-0000-4000-8000-000000000002','teacher','e1000000-0000-4000-8000-000000000004'),
 ('e1000000-0000-4000-8000-000000000003','chairman','e1000000-0000-4000-8000-000000000004');
insert into public.teacher_profiles(user_id,department_id) values ('e1000000-0000-4000-8000-000000000002','e1000000-0000-4000-8000-000000000004');
insert into public.academic_sessions(id,department_id,batch,name,created_by,status) values ('e1000000-0000-4000-8000-000000000005','e1000000-0000-4000-8000-000000000004','2026','Tasks','e1000000-0000-4000-8000-000000000003','open');
insert into public.session_members(session_id,student_user_id,status,matched_batch,reviewed_by,reviewed_at) values ('e1000000-0000-4000-8000-000000000005','e1000000-0000-4000-8000-000000000001','active',true,'e1000000-0000-4000-8000-000000000003',now());
select public.create_student_group('e1000000-0000-4000-8000-000000000005','Task group','e1000000-0000-4000-8000-000000000001') as group_id \gset
select public.confirm_student_group(:'group_id','e1000000-0000-4000-8000-000000000001');
insert into public.allocation_runs(id,session_id,input_snapshot,ranking_method,run_by,status,published_at) values ('e1000000-0000-4000-8000-000000000006','e1000000-0000-4000-8000-000000000005','{}','highest_member_cgpa','e1000000-0000-4000-8000-000000000003','published',now());
insert into public.allocations(run_id,session_id,group_id,teacher_user_id,reason) values ('e1000000-0000-4000-8000-000000000006','e1000000-0000-4000-8000-000000000005',:'group_id','e1000000-0000-4000-8000-000000000002','{"code":"test"}');
insert into public.tasks(id,group_id,title,stage,weight,created_by) values ('e1000000-0000-4000-8000-000000000007',:'group_id','Proposal draft','proposal',40,'e1000000-0000-4000-8000-000000000002'), ('e1000000-0000-4000-8000-000000000008',:'group_id','Literature review','literature_review',60,'e1000000-0000-4000-8000-000000000002');
reset role;
set local role authenticated;
select test_helpers.assume_user('e1000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.tasks),2,'group students can read their tasks');
select throws_ok($$insert into public.tasks(group_id,title,stage,weight,created_by) values ('e1000000-0000-4000-8000-000000000005','Forbidden','proposal',1,'e1000000-0000-4000-8000-000000000001')$$,'42501',null,'students cannot directly create tasks');
select throws_ok($$update public.tasks set status='approved' where id='e1000000-0000-4000-8000-000000000007'$$,'42501',null,'students cannot approve tasks directly');
select test_helpers.assume_user('e1000000-0000-4000-8000-000000000002');
select is((select count(*)::integer from public.tasks),2,'assigned supervisor can read tasks');
reset role;
set local role service_role;
select throws_ok(format('select public.advance_group_stage(%L,%L)', :'group_id','e1000000-0000-4000-8000-000000000002'),'23514',null,'stage advancement is blocked while current-stage tasks remain open');
select throws_ok(format('insert into public.tasks(group_id,title,stage,weight,created_by) values (%L,%L,%L,%s,%L)', :'group_id','Excess weight','proposal','1.01','e1000000-0000-4000-8000-000000000002'),'23514',null,'database prevents active task weights from exceeding 100 percent');
update public.tasks set status='approved' where id='e1000000-0000-4000-8000-000000000007';
update public.tasks set status='approved' where id='e1000000-0000-4000-8000-000000000008';
select is(public.group_task_progress(:'group_id'),100::numeric,'progress sums approved task weights');
select is(public.advance_group_stage(:'group_id','e1000000-0000-4000-8000-000000000002'),'literature_review','assigned supervisor can advance after stage approval and 100 percent weight');
select throws_ok(format('select public.advance_group_stage(%L,%L)', :'group_id','e1000000-0000-4000-8000-000000000001'),'42501',null,'a student cannot advance a group stage');
select is((select current_stage from public.groups where id=:'group_id'),'literature_review','stage advances in the required order');
select * from finish();
rollback;
