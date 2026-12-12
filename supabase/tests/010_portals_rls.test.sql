begin;
\ir helpers/roles.psql
select plan(6);
select test_helpers.create_user('a1000000-0000-4000-8000-000000000001', 'portal-student@example.test');
select test_helpers.create_user('a1000000-0000-4000-8000-000000000002', 'portal-teacher@example.test');
select test_helpers.create_user('a1000000-0000-4000-8000-000000000003', 'portal-chair@example.test');
insert into public.departments(id,name,code) values ('a1000000-0000-4000-8000-000000000004','Portal Department','PORT');
set local role service_role;
insert into public.user_roles(user_id,role,department_id) values
 ('a1000000-0000-4000-8000-000000000001','student','a1000000-0000-4000-8000-000000000004'),
 ('a1000000-0000-4000-8000-000000000002','teacher','a1000000-0000-4000-8000-000000000004'),
 ('a1000000-0000-4000-8000-000000000003','chairman','a1000000-0000-4000-8000-000000000004');
insert into public.teacher_profiles(user_id,department_id) values ('a1000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000004');
insert into public.academic_sessions(id,department_id,batch,name,created_by) values ('a1000000-0000-4000-8000-000000000005','a1000000-0000-4000-8000-000000000004','2026','Portal 2026','a1000000-0000-4000-8000-000000000003');
insert into public.teacher_sessions(session_id,teacher_user_id,enrolled_by) values ('a1000000-0000-4000-8000-000000000005','a1000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000003');
reset role;
set local role authenticated;
select test_helpers.assume_user('a1000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.academic_sessions),0,'student cannot read portals without membership');
select throws_ok($$insert into public.session_members(session_id,student_user_id) values('a1000000-0000-4000-8000-000000000005',auth.uid())$$,'42501',null,'student cannot self-enrol through table write');
reset role;
set local role service_role;
insert into public.session_members(session_id,student_user_id,status,matched_batch,reviewed_by,reviewed_at) values ('a1000000-0000-4000-8000-000000000005','a1000000-0000-4000-8000-000000000001','active',true,'a1000000-0000-4000-8000-000000000003',now());
reset role;
set local role authenticated;
select test_helpers.assume_user('a1000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.academic_sessions),1,'active student can read own portal rules');
select is((select count(*)::integer from public.session_members),1,'student can read own session membership');
reset role;
set local role authenticated;
select test_helpers.assume_user('a1000000-0000-4000-8000-000000000002');
select is((select count(*)::integer from public.academic_sessions),1,'enrolled teacher can read portal');
select throws_ok($$insert into public.teacher_sessions(session_id,teacher_user_id,enrolled_by) values('a1000000-0000-4000-8000-000000000005',auth.uid(),auth.uid())$$,'42501',null,'teacher cannot change session enrolment directly');
select * from finish();
rollback;
