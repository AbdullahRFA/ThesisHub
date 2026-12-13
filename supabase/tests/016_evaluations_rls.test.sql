begin;
\ir helpers/roles.psql
select plan(6);
select test_helpers.create_user('e1600000-0000-4000-8000-000000000001','eval-student-a@example.test');
select test_helpers.create_user('e1600000-0000-4000-8000-000000000002','eval-student-b@example.test');
select test_helpers.create_user('e1600000-0000-4000-8000-000000000003','eval-teacher@example.test');
select test_helpers.create_user('e1600000-0000-4000-8000-000000000004','eval-chair@example.test');
insert into public.departments(id,name,code) values ('e1600000-0000-4000-8000-000000000005','Evaluation Department','EVAL');
set local role service_role;
insert into public.user_roles(user_id,role,department_id) values
 ('e1600000-0000-4000-8000-000000000001','student','e1600000-0000-4000-8000-000000000005'),
 ('e1600000-0000-4000-8000-000000000002','student','e1600000-0000-4000-8000-000000000005'),
 ('e1600000-0000-4000-8000-000000000003','teacher','e1600000-0000-4000-8000-000000000005'),
 ('e1600000-0000-4000-8000-000000000004','chairman','e1600000-0000-4000-8000-000000000005');
insert into public.teacher_profiles(user_id,department_id) values ('e1600000-0000-4000-8000-000000000003','e1600000-0000-4000-8000-000000000005');
insert into public.academic_sessions(id,department_id,batch,name,created_by,status) values ('e1600000-0000-4000-8000-000000000006','e1600000-0000-4000-8000-000000000005','2026','Evaluation','e1600000-0000-4000-8000-000000000004','open');
insert into public.teacher_sessions(session_id,teacher_user_id,enrolled_by) values ('e1600000-0000-4000-8000-000000000006','e1600000-0000-4000-8000-000000000003','e1600000-0000-4000-8000-000000000004');
insert into public.session_members(session_id,student_user_id,status,matched_batch,reviewed_by,reviewed_at) values
 ('e1600000-0000-4000-8000-000000000006','e1600000-0000-4000-8000-000000000001','active',true,'e1600000-0000-4000-8000-000000000004',now()),
 ('e1600000-0000-4000-8000-000000000006','e1600000-0000-4000-8000-000000000002','active',true,'e1600000-0000-4000-8000-000000000004',now());
select public.create_student_group('e1600000-0000-4000-8000-000000000006','Group A','e1600000-0000-4000-8000-000000000001') as group_a \gset
select public.confirm_student_group(:'group_a','e1600000-0000-4000-8000-000000000001');
select public.create_student_group('e1600000-0000-4000-8000-000000000006','Group B','e1600000-0000-4000-8000-000000000002') as group_b \gset
select public.confirm_student_group(:'group_b','e1600000-0000-4000-8000-000000000002');
insert into public.evaluator_assignments(id,session_id,group_id,criterion,evaluator_user_id,appointed_by) values
 ('e1600000-0000-4000-8000-000000000007','e1600000-0000-4000-8000-000000000006',:'group_a','Literature Review','e1600000-0000-4000-8000-000000000003','e1600000-0000-4000-8000-000000000004'),
 ('e1600000-0000-4000-8000-000000000008','e1600000-0000-4000-8000-000000000006',:'group_a','Methodology','e1600000-0000-4000-8000-000000000003','e1600000-0000-4000-8000-000000000004'),
 ('e1600000-0000-4000-8000-000000000009','e1600000-0000-4000-8000-000000000006',:'group_b','Literature Review','e1600000-0000-4000-8000-000000000003','e1600000-0000-4000-8000-000000000004');
insert into public.evaluations(id,assignment_id,group_id,session_id,criterion,student_user_id,mark,status,published_at) values
 ('e1600000-0000-4000-8000-000000000010','e1600000-0000-4000-8000-000000000007',:'group_a','e1600000-0000-4000-8000-000000000006','Literature Review','e1600000-0000-4000-8000-000000000001',18,'published',now()),
 ('e1600000-0000-4000-8000-000000000011','e1600000-0000-4000-8000-000000000008',:'group_a','e1600000-0000-4000-8000-000000000006','Methodology','e1600000-0000-4000-8000-000000000001',16,'draft',null),
 ('e1600000-0000-4000-8000-000000000012','e1600000-0000-4000-8000-000000000009',:'group_b','e1600000-0000-4000-8000-000000000006','Literature Review','e1600000-0000-4000-8000-000000000002',15,'published',now());
insert into public.evaluation_results(id,group_id,session_id,student_user_id,criterion_averages,total,status,published_at) values
 ('e1600000-0000-4000-8000-000000000013',:'group_a','e1600000-0000-4000-8000-000000000006','e1600000-0000-4000-8000-000000000001','{"Literature Review":18}'::jsonb,18,'published',now()),
 ('e1600000-0000-4000-8000-000000000014',:'group_b','e1600000-0000-4000-8000-000000000006','e1600000-0000-4000-8000-000000000002','{"Literature Review":15}'::jsonb,15,'published',now());
reset role;
set local role authenticated;
select test_helpers.assume_user('e1600000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.evaluations),0,'student cannot read evaluator component marks');
select is((select count(*)::integer from public.evaluation_results),1,'student sees only their own published final result');
select is((select count(*)::integer from public.evaluator_assignments),0,'student cannot inspect evaluator appointments');
select throws_ok($$insert into public.evaluator_assignments(session_id,group_id,criterion,evaluator_user_id,appointed_by) values ('e1600000-0000-4000-8000-000000000006','e1600000-0000-4000-8000-000000000001','Methodology','e1600000-0000-4000-8000-000000000003','e1600000-0000-4000-8000-000000000001')$$,'42501',null,'students cannot appoint evaluators directly');
select test_helpers.assume_user('e1600000-0000-4000-8000-000000000003');
select is((select count(*)::integer from public.evaluations),3,'appointed evaluator can read drafts and published marks assigned to them');
reset role;
set local role service_role;
select is((select count(*)::integer from public.evaluations where status='draft'),1,'draft mark persists for the assigned evaluator');
select * from finish();
rollback;
