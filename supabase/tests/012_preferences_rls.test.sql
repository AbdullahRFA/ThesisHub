begin;
\ir helpers/roles.psql
select plan(10);
select test_helpers.create_user('c1000000-0000-4000-8000-000000000001', 'preference-student@example.test');
select test_helpers.create_user('c1000000-0000-4000-8000-000000000002', 'preference-teacher@example.test');
select test_helpers.create_user('c1000000-0000-4000-8000-000000000003', 'preference-chair@example.test');
select test_helpers.create_user('c1000000-0000-4000-8000-000000000006', 'preference-teacher-two@example.test');
insert into public.departments(id,name,code) values ('c1000000-0000-4000-8000-000000000004','Preference Department','PREF');
set local role service_role;
insert into public.user_roles(user_id,role,department_id) values
 ('c1000000-0000-4000-8000-000000000001','student','c1000000-0000-4000-8000-000000000004'),
 ('c1000000-0000-4000-8000-000000000002','teacher','c1000000-0000-4000-8000-000000000004'),
 ('c1000000-0000-4000-8000-000000000003','chairman','c1000000-0000-4000-8000-000000000004'),
 ('c1000000-0000-4000-8000-000000000006','teacher','c1000000-0000-4000-8000-000000000004');
insert into public.teacher_profiles(user_id,department_id) values
 ('c1000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000004'),
 ('c1000000-0000-4000-8000-000000000006','c1000000-0000-4000-8000-000000000004');
insert into public.academic_sessions(id,department_id,batch,name,created_by,status,minimum_preferences) values ('c1000000-0000-4000-8000-000000000005','c1000000-0000-4000-8000-000000000004','2026','Preferences 2026','c1000000-0000-4000-8000-000000000003','open',2);
insert into public.teacher_sessions(session_id,teacher_user_id,enrolled_by) values
 ('c1000000-0000-4000-8000-000000000005','c1000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000003'),
 ('c1000000-0000-4000-8000-000000000005','c1000000-0000-4000-8000-000000000006','c1000000-0000-4000-8000-000000000003');
insert into public.session_members(session_id,student_user_id,status,matched_batch,reviewed_by,reviewed_at) values ('c1000000-0000-4000-8000-000000000005','c1000000-0000-4000-8000-000000000001','active',true,'c1000000-0000-4000-8000-000000000003',now());
select public.create_student_group('c1000000-0000-4000-8000-000000000005','Preference group','c1000000-0000-4000-8000-000000000001') as group_id \gset
select public.confirm_student_group(:'group_id','c1000000-0000-4000-8000-000000000001');
select public.submit_group_preferences(:'group_id',array['c1000000-0000-4000-8000-000000000002'::uuid,'c1000000-0000-4000-8000-000000000006'::uuid]);
reset role;
select throws_ok(format('select public.submit_group_preferences(%L,array[%L::uuid,%L::uuid])', :'group_id','c1000000-0000-4000-8000-000000000002','c1000000-0000-4000-8000-000000000002'),'23505',null,'server rejects a duplicate teacher in one submitted ranking');
select throws_ok(format('select public.submit_group_preferences(%L,array[%L::uuid])', :'group_id','c1000000-0000-4000-8000-000000000002'),'23514',null,'server enforces the configured minimum preference count');
select throws_ok(format('insert into public.preferences(group_id,teacher_user_id,rank) values (%L,%L,1)', :'group_id','c1000000-0000-4000-8000-000000000006'),'23505',null,'database prevents duplicate ranks even through privileged direct writes');
select throws_ok(format('insert into public.preferences(group_id,teacher_user_id,rank) values (%L,%L,3)', :'group_id','c1000000-0000-4000-8000-000000000002'),'23505',null,'database prevents the same teacher appearing twice even through privileged direct writes');
update public.teacher_sessions set available=false where session_id='c1000000-0000-4000-8000-000000000005' and teacher_user_id='c1000000-0000-4000-8000-000000000006';
select lives_ok(format('select public.submit_group_preferences(%L,array[%L::uuid])', :'group_id','c1000000-0000-4000-8000-000000000002'),'effective minimum is capped at the one available teacher');
update public.academic_sessions set preference_deadline=now()-interval '1 second' where id='c1000000-0000-4000-8000-000000000005';
select throws_ok(format('select public.submit_group_preferences(%L,array[%L::uuid])', :'group_id','c1000000-0000-4000-8000-000000000002'),'23514',null,'database rejects a submission after the deadline');
select is((select state::text from public.groups where id=:'group_id'),'active','successful preference submission moves confirmed groups to Active');
select ok((select preference_submitted_at is not null from public.groups where id=:'group_id'),'final submission time is persisted for allocation tie-breaking');
set local role authenticated;
select test_helpers.assume_user('c1000000-0000-4000-8000-000000000001');
select is((select count(*)::integer from public.preferences where group_id=:'group_id'),1,'group members can read the submitted ranked list');
select throws_ok(format('insert into public.preferences(group_id,teacher_user_id,rank) values (%L,%L,1)', :'group_id','c1000000-0000-4000-8000-000000000002'),'42501',null,'students cannot bypass the deadline and submission rules with direct table writes');
select * from finish();
rollback;
