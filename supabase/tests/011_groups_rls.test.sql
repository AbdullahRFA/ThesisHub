begin;
\ir helpers/roles.psql
select plan(12);
select test_helpers.create_user('b1000000-0000-4000-8000-000000000001', 'group-one@example.test');
select test_helpers.create_user('b1000000-0000-4000-8000-000000000002', 'group-two@example.test');
select test_helpers.create_user('b1000000-0000-4000-8000-000000000003', 'group-three@example.test');
select test_helpers.create_user('b1000000-0000-4000-8000-000000000004', 'group-chair@example.test');
select test_helpers.create_user('b1000000-0000-4000-8000-000000000008', 'group-four@example.test');
select test_helpers.create_user('b1000000-0000-4000-8000-000000000009', 'group-five@example.test');
insert into public.departments(id,name,code) values ('b1000000-0000-4000-8000-000000000005','Groups Department','GRPS');
set local role service_role;
insert into public.user_roles(user_id,role,department_id) values
 ('b1000000-0000-4000-8000-000000000001','student','b1000000-0000-4000-8000-000000000005'),
 ('b1000000-0000-4000-8000-000000000002','student','b1000000-0000-4000-8000-000000000005'),
 ('b1000000-0000-4000-8000-000000000003','student','b1000000-0000-4000-8000-000000000005'),
 ('b1000000-0000-4000-8000-000000000008','student','b1000000-0000-4000-8000-000000000005'),
 ('b1000000-0000-4000-8000-000000000009','student','b1000000-0000-4000-8000-000000000005'),
 ('b1000000-0000-4000-8000-000000000004','chairman','b1000000-0000-4000-8000-000000000005');
insert into public.academic_sessions(id,department_id,batch,name,group_size_limit,status,created_by) values
 ('b1000000-0000-4000-8000-000000000006','b1000000-0000-4000-8000-000000000005','2026','Groups 2026',2,'open','b1000000-0000-4000-8000-000000000004'),
 ('b1000000-0000-4000-8000-000000000007','b1000000-0000-4000-8000-000000000005','2027','Individuals 2027',1,'open','b1000000-0000-4000-8000-000000000004');
insert into public.session_members(session_id,student_user_id,status,matched_batch,reviewed_by,reviewed_at) values
 ('b1000000-0000-4000-8000-000000000006','b1000000-0000-4000-8000-000000000001','active',true,'b1000000-0000-4000-8000-000000000004',now()),
 ('b1000000-0000-4000-8000-000000000006','b1000000-0000-4000-8000-000000000002','active',true,'b1000000-0000-4000-8000-000000000004',now()),
 ('b1000000-0000-4000-8000-000000000006','b1000000-0000-4000-8000-000000000003','active',true,'b1000000-0000-4000-8000-000000000004',now()),
 ('b1000000-0000-4000-8000-000000000006','b1000000-0000-4000-8000-000000000008','active',true,'b1000000-0000-4000-8000-000000000004',now()),
 ('b1000000-0000-4000-8000-000000000007','b1000000-0000-4000-8000-000000000009','active',true,'b1000000-0000-4000-8000-000000000004',now()),
 ('b1000000-0000-4000-8000-000000000007','b1000000-0000-4000-8000-000000000001','active',true,'b1000000-0000-4000-8000-000000000004',now());
select public.create_student_group('b1000000-0000-4000-8000-000000000006','Alpha','b1000000-0000-4000-8000-000000000001') as alpha \gset
select public.create_student_group('b1000000-0000-4000-8000-000000000006','Beta','b1000000-0000-4000-8000-000000000003') as beta \gset
insert into public.invitations(group_id,invitee_user_id,invited_by) values
 (:'alpha','b1000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000001'),
 (:'beta','b1000000-0000-4000-8000-000000000002','b1000000-0000-4000-8000-000000000003');
select id as alpha_invite from public.invitations where group_id=:'alpha' \gset
select id as beta_invite from public.invitations where group_id=:'beta' \gset
select is(public.accept_group_invitation(:'alpha_invite','b1000000-0000-4000-8000-000000000002'), :'alpha'::uuid, 'accept joins the selected group');
select is((select count(*)::integer from public.group_members where group_id=:'alpha'), 2, 'group cannot exceed its two-person limit');
select is((select status::text from public.invitations where id=:'beta_invite'), 'cancelled', 'accepting one invitation cancels the others');
select throws_ok(format('select public.accept_group_invitation(%L, %L)', :'beta_invite', 'b1000000-0000-4000-8000-000000000002'), '23514', null, 'a competing acceptance after the winner cannot join a second group');
select throws_ok($$select public.create_student_group('b1000000-0000-4000-8000-000000000006','Duplicate','b1000000-0000-4000-8000-000000000002')$$, '23505', null, 'a student cannot create a second group in a portal');
select throws_ok($$insert into public.invitations(group_id,invitee_user_id,invited_by) values(public.create_student_group('b1000000-0000-4000-8000-000000000007','Solo','b1000000-0000-4000-8000-000000000001'),'b1000000-0000-4000-8000-000000000001','b1000000-0000-4000-8000-000000000001')$$, '23514', null, 'individual groups cannot receive invitations');
select public.confirm_student_group(:'beta','b1000000-0000-4000-8000-000000000003');
update public.academic_sessions set group_deadline=now()-interval '1 minute' where id='b1000000-0000-4000-8000-000000000006';
select lives_ok(format('select public.chairman_change_group_member(%L,%L,%L)', :'beta', 'b1000000-0000-4000-8000-000000000008', 'add'), 'Chairman can add a member after the formation deadline');
select is((select count(*)::integer from public.group_members where group_id=:'beta'), 2, 'Chairman change still obeys the database size limit');
select throws_ok(format('select public.chairman_change_group_member(%L,%L,%L)', :'beta', 'b1000000-0000-4000-8000-000000000009', 'add'), '23514', null, 'a full group rejects an extra member at the database boundary');
select create_student_group('b1000000-0000-4000-8000-000000000007','Solo','b1000000-0000-4000-8000-000000000001') as solo \gset
select throws_ok(format('select public.chairman_change_group_member(%L,%L,%L)', :'solo', 'b1000000-0000-4000-8000-000000000009', 'add'), '23514', null, 'an individual group remains limited to one student');
reset role;
set local role authenticated;
select test_helpers.assume_user('b1000000-0000-4000-8000-000000000002');
select throws_ok($$insert into public.group_members(group_id,session_id,student_user_id) values('b1000000-0000-4000-8000-000000000000','b1000000-0000-4000-8000-000000000006',auth.uid())$$, '42501', null, 'students cannot write membership rows directly');
select is((select count(*)::integer from public.groups), 2, 'student reads groups in their portal membership');
select * from finish();
rollback;
