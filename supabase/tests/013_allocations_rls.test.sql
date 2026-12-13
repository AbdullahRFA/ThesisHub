begin;
\ir helpers/roles.psql
select plan(5);
select test_helpers.create_user('d1000000-0000-4000-8000-000000000001', 'allocation-student@example.test');
select test_helpers.create_user('d1000000-0000-4000-8000-000000000002', 'allocation-teacher@example.test');
select test_helpers.create_user('d1000000-0000-4000-8000-000000000003', 'allocation-chair@example.test');
insert into public.departments(id,name,code) values ('d1000000-0000-4000-8000-000000000004','Allocation Department','ALOC');
set local role service_role;
insert into public.user_roles(user_id,role,department_id) values
 ('d1000000-0000-4000-8000-000000000001','student','d1000000-0000-4000-8000-000000000004'),
 ('d1000000-0000-4000-8000-000000000002','teacher','d1000000-0000-4000-8000-000000000004'),
 ('d1000000-0000-4000-8000-000000000003','chairman','d1000000-0000-4000-8000-000000000004');
insert into public.teacher_profiles(user_id,department_id) values ('d1000000-0000-4000-8000-000000000002','d1000000-0000-4000-8000-000000000004');
insert into public.academic_sessions(id,department_id,batch,name,created_by,status) values ('d1000000-0000-4000-8000-000000000005','d1000000-0000-4000-8000-000000000004','2026','Allocation 2026','d1000000-0000-4000-8000-000000000003','open');
insert into public.session_members(session_id,student_user_id,status,matched_batch,reviewed_by,reviewed_at) values ('d1000000-0000-4000-8000-000000000005','d1000000-0000-4000-8000-000000000001','active',true,'d1000000-0000-4000-8000-000000000003',now());
select public.create_student_group('d1000000-0000-4000-8000-000000000005','Draft allocation','d1000000-0000-4000-8000-000000000001') as group_id \gset
select public.confirm_student_group(:'group_id','d1000000-0000-4000-8000-000000000001');
insert into public.allocation_runs(id,session_id,input_snapshot,ranking_method,run_by,status) values ('d1000000-0000-4000-8000-000000000006','d1000000-0000-4000-8000-000000000005','{}','highest_member_cgpa','d1000000-0000-4000-8000-000000000003','draft');
insert into public.allocations(run_id,session_id,group_id,teacher_user_id,reason) values ('d1000000-0000-4000-8000-000000000006','d1000000-0000-4000-8000-000000000005',:'group_id','d1000000-0000-4000-8000-000000000002','{"code":"preference"}');
reset role;
set local role authenticated;
select test_helpers.assume_user('d1000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.allocations),0,'students cannot see draft allocations');
select is((select count(*)::integer from public.allocation_runs),0,'students cannot see draft runs');
select throws_ok(format('insert into public.allocations(run_id,session_id,group_id,reason) values (%L,%L,%L,%L)', 'd1000000-0000-4000-8000-000000000006','d1000000-0000-4000-8000-000000000005',:'group_id','{}'),'42501',null,'students cannot write allocations');
select test_helpers.assume_user('d1000000-0000-4000-8000-000000000002');
select is((select count(*)::integer from public.allocations),0,'teachers cannot see draft allocations');
reset role;
set local role authenticated;
select test_helpers.assume_user('d1000000-0000-4000-8000-000000000003');
select is((select count(*)::integer from public.allocations),1,'Chairman can review draft allocations');
select * from finish();
rollback;
