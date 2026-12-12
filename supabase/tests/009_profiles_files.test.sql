begin;
\ir helpers/roles.psql
select plan(10);

select test_helpers.create_user('a9000000-0000-4000-8000-000000000001', 'profile-student@example.test');
select test_helpers.create_user('a9000000-0000-4000-8000-000000000002', 'profile-chair@example.test');
select test_helpers.create_user('a9000000-0000-4000-8000-000000000004', 'profile-second@example.test');
select test_helpers.create_user('a9000000-0000-4000-8000-000000000005', 'profile-admin@example.test');
insert into public.departments (id, name, code)
values ('a9000000-0000-4000-8000-000000000003', 'Profile Department', 'PROF');
set local role service_role;
insert into public.user_roles(user_id, role, department_id) values
 ('a9000000-0000-4000-8000-000000000001', 'student', 'a9000000-0000-4000-8000-000000000003'),
 ('a9000000-0000-4000-8000-000000000002', 'chairman', 'a9000000-0000-4000-8000-000000000003'),
 ('a9000000-0000-4000-8000-000000000005', 'super_admin', null);
insert into public.student_records(user_id, department_id, student_id, registration_number, batch, cgpa, email)
values ('a9000000-0000-4000-8000-000000000001', 'a9000000-0000-4000-8000-000000000003', 'S-001', 'R-001', '2026', 3.5, 'profile-student@example.test');
update public.student_records set cgpa_verified = true, cgpa_verified_at = now(), cgpa_verified_by = 'a9000000-0000-4000-8000-000000000002'
where user_id = 'a9000000-0000-4000-8000-000000000001';
insert into public.student_records(department_id, student_id, registration_number, batch, cgpa, email, cgpa_verified, cgpa_verified_at, cgpa_verified_by)
values ('a9000000-0000-4000-8000-000000000003', 'S-002', 'R-002', '2026', 3.8, 'future-student@example.test', true, now(), 'a9000000-0000-4000-8000-000000000002');
reset role;

set local role authenticated;
select test_helpers.assume_user('a9000000-0000-4000-8000-000000000001');
select is((select cgpa from public.student_records where user_id = auth.uid()), 3.5::numeric, 'student can read their record');
select throws_ok($$update public.student_records set cgpa = 2.0 where user_id = auth.uid()$$, '42501', null, 'student cannot update CGPA directly');
select throws_ok($$update public.student_records set cgpa_verified = false where user_id = auth.uid()$$, '42501', null, 'student cannot unverify CGPA directly');
select throws_ok($$insert into public.upload_files(owner_id,purpose,object_path,original_name,content_type,size_bytes) values(auth.uid(),'profile_photo',auth.uid()::text||'/bad','bad.jpg','image/jpeg',12)$$, '42501', null, 'client cannot forge scan metadata');
select throws_ok($$update public.profiles set photo_url='other-user/private/file' where user_id=auth.uid()$$, '42501', null, 'client cannot bypass upload pipeline for profile photos');
reset role;

set local role authenticated;
select test_helpers.assume_user('a9000000-0000-4000-8000-000000000005');
select is((select count(*)::integer from public.student_records), 2, 'Super Admin can read linked and imported student records');
reset role;

select test_helpers.create_user('a9000000-0000-4000-8000-000000000006', 'future-student@example.test');
select is((select user_id from public.student_records where email='future-student@example.test'), 'a9000000-0000-4000-8000-000000000006'::uuid, 'imported student record links when the student signs up');

select throws_ok($$insert into public.student_records(user_id,department_id,student_id,registration_number,batch,cgpa,email) values('a9000000-0000-4000-8000-000000000004','a9000000-0000-4000-8000-000000000003','S-001','R-003','2026',3.2,'profile-second@example.test')$$, '23505', null, 'student ID is unique');
select throws_ok($$insert into public.student_records(user_id,department_id,student_id,registration_number,batch,cgpa,email) values('a9000000-0000-4000-8000-000000000004','a9000000-0000-4000-8000-000000000003','S-003','R-001','2026',3.2,'profile-second@example.test')$$, '23505', null, 'registration number is unique');
select is((select scan_status::text from public.upload_files where object_path='missing'), null::text, 'unregistered files cannot be downloaded');
select * from finish();
rollback;
