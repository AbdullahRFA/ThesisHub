begin;
\ir helpers/roles.psql
select plan(14);
select test_helpers.create_user('e1700000-0000-4000-8000-000000000001','publish-student@example.test');
select test_helpers.create_user('e1700000-0000-4000-8000-000000000002','publish-supervisor@example.test');
select test_helpers.create_user('e1700000-0000-4000-8000-000000000003','publish-evaluator@example.test');
select test_helpers.create_user('e1700000-0000-4000-8000-000000000004','publish-chair@example.test');
insert into public.departments(id,name,code) values ('e1700000-0000-4000-8000-000000000005','Publish Department','PUB');
set local role service_role;
insert into public.user_roles(user_id,role,department_id) values
 ('e1700000-0000-4000-8000-000000000001','student','e1700000-0000-4000-8000-000000000005'),
 ('e1700000-0000-4000-8000-000000000002','teacher','e1700000-0000-4000-8000-000000000005'),
 ('e1700000-0000-4000-8000-000000000003','teacher','e1700000-0000-4000-8000-000000000005'),
 ('e1700000-0000-4000-8000-000000000004','chairman','e1700000-0000-4000-8000-000000000005');
insert into public.teacher_profiles(user_id,department_id) values
 ('e1700000-0000-4000-8000-000000000002','e1700000-0000-4000-8000-000000000005'),
 ('e1700000-0000-4000-8000-000000000003','e1700000-0000-4000-8000-000000000005');
insert into public.academic_sessions(id,department_id,batch,name,created_by,status,marking_mode,rubric,evaluator_modes) values
 ('e1700000-0000-4000-8000-000000000006','e1700000-0000-4000-8000-000000000005','2026','Published marks','e1700000-0000-4000-8000-000000000004','open','group',
  '[{"name":"Criterion One","marks":50},{"name":"Criterion Two","marks":50}]'::jsonb,
  '{"Criterion One":"both","Criterion Two":"supervisor"}'::jsonb);
insert into public.teacher_sessions(session_id,teacher_user_id,enrolled_by) values
 ('e1700000-0000-4000-8000-000000000006','e1700000-0000-4000-8000-000000000002','e1700000-0000-4000-8000-000000000004'),
 ('e1700000-0000-4000-8000-000000000006','e1700000-0000-4000-8000-000000000003','e1700000-0000-4000-8000-000000000004');
update public.teacher_sessions set available=false where session_id='e1700000-0000-4000-8000-000000000006' and teacher_user_id='e1700000-0000-4000-8000-000000000003';
insert into public.session_members(session_id,student_user_id,status,matched_batch,reviewed_by,reviewed_at) values
 ('e1700000-0000-4000-8000-000000000006','e1700000-0000-4000-8000-000000000001','active',true,'e1700000-0000-4000-8000-000000000004',now());
select public.create_student_group('e1700000-0000-4000-8000-000000000006','Group','e1700000-0000-4000-8000-000000000001') as group_id \gset
select public.confirm_student_group(:'group_id','e1700000-0000-4000-8000-000000000001');
insert into public.allocation_runs(id,session_id,input_snapshot,ranking_method,status,run_by,completed_at,published_at) values
 ('e1700000-0000-4000-8000-000000000007','e1700000-0000-4000-8000-000000000006','{}','highest_member_cgpa','published','e1700000-0000-4000-8000-000000000004',now(),now());
insert into public.allocations(id,run_id,session_id,group_id,teacher_user_id,reason) values
 ('e1700000-0000-4000-8000-000000000008','e1700000-0000-4000-8000-000000000007','e1700000-0000-4000-8000-000000000006',:'group_id','e1700000-0000-4000-8000-000000000002','{}');
update public.groups set state='assigned' where id=:'group_id';
select public.replace_evaluator_assignments(
 'e1700000-0000-4000-8000-000000000006','e1700000-0000-4000-8000-000000000004',
 pg_catalog.jsonb_build_array(
  pg_catalog.jsonb_build_object('groupId',:'group_id','criterion','Criterion One','teacherUserIds',pg_catalog.jsonb_build_array('e1700000-0000-4000-8000-000000000002','e1700000-0000-4000-8000-000000000003')),
  pg_catalog.jsonb_build_object('groupId',:'group_id','criterion','Criterion Two','teacherUserIds',pg_catalog.jsonb_build_array('e1700000-0000-4000-8000-000000000002'))
 ));
select is((select count(*)::integer from public.evaluator_assignments where group_id=:'group_id'),3,'Chairman appointments create one assignment per evaluator and criterion');
select is((select count(*)::integer from public.audit_logs where action='evaluation.evaluators_appointed'),2,'each group criterion appointment is audited');
insert into public.evaluations(assignment_id,group_id,session_id,criterion,mark,status)
 select id,group_id,session_id,criterion,case when evaluator_user_id='e1700000-0000-4000-8000-000000000002' then 18.005 else 20 end,'draft'
 from public.evaluator_assignments where group_id=:'group_id' and criterion='Criterion One';
select throws_ok(format('select * from public.publish_group_evaluations(%L::uuid,%L::uuid,%L::uuid)','e1700000-0000-4000-8000-000000000006',:'group_id','e1700000-0000-4000-8000-000000000004'),'23514',null,'publication is blocked while a required mark is missing');
insert into public.evaluations(assignment_id,group_id,session_id,criterion,mark,status)
 select id,group_id,session_id,criterion,40,'draft' from public.evaluator_assignments
 where group_id=:'group_id' and criterion='Criterion Two';
select * from public.publish_group_evaluations('e1700000-0000-4000-8000-000000000006',:'group_id','e1700000-0000-4000-8000-000000000004');
select is((select state::text from public.groups where id=:'group_id'),'completed','publication moves the group to Completed');
select is((select (criterion_averages->>'Criterion One')::numeric from public.evaluation_results where group_id=:'group_id'),19.0025::numeric,'multiple evaluator marks are averaged and retained exactly');
select is((select total from public.evaluation_results where group_id=:'group_id'),59.0025::numeric,'criterion averages sum to an exact total out of 100');
select is((select count(*)::integer from public.evaluations where group_id=:'group_id' and status='published'),3,'all draft evaluator marks become published');
select throws_ok(format('select public.save_evaluation_mark(%L::uuid,%L,%L::uuid,null,20,null,null)',:'group_id','Criterion One','e1700000-0000-4000-8000-000000000002'),'22023',null,'amending a published mark requires a reason');
select public.save_evaluation_mark(:'group_id','Criterion One','e1700000-0000-4000-8000-000000000002',null,20,null,'Corrected after review');
select is((select total from public.evaluation_results where group_id=:'group_id'),60::numeric,'reasoned amendment recalculates the exact total');
select is((select status::text from public.evaluation_results where group_id=:'group_id'),'amended','reasoned amendment updates result status');
select is((select reason from public.audit_logs where action='evaluation.mark_amended' order by created_at desc limit 1),'Corrected after review','amendment reason is retained in audit');
select is((select count(*)::integer from public.notifications where recipient_id='e1700000-0000-4000-8000-000000000002' and event='evaluation.final_marks_published'),2,'appointed evaluator is notified for both appointed criteria after publication');
reset role;
set local role authenticated;
select test_helpers.assume_user('e1700000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.evaluation_results),1,'student can read only their own published result');
select is((select count(*)::integer from public.evaluations),0,'student cannot read evaluator marks');
select * from finish();
rollback;
