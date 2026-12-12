begin;
select plan(7);

insert into auth.users (id, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, aud, role)
values
  ('50000000-0000-4000-8000-000000000001', 'notify-one@example.test', '', now(), '{}', '{}', 'authenticated', 'authenticated'),
  ('50000000-0000-4000-8000-000000000002', 'notify-two@example.test', '', now(), '{}', '{}', 'authenticated', 'authenticated');

insert into public.departments (id, name, code)
values ('60000000-0000-4000-8000-000000000001', 'Notification Department', 'NOTI');

insert into public.user_roles (user_id, role, department_id)
values
  ('50000000-0000-4000-8000-000000000001', 'student', '60000000-0000-4000-8000-000000000001'),
  ('50000000-0000-4000-8000-000000000002', 'student', '60000000-0000-4000-8000-000000000001');

insert into public.notifications (department_id, recipient_id, event, data, email_status, email_queued_at)
values
  ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'group.invitation', '{"group_id":"g1"}', 'pending', now()),
  ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000002', 'task.created', '{"task_id":"t1"}', 'not_required', null);

set local role authenticated;
set local request.jwt.claim.sub = '50000000-0000-4000-8000-000000000001';

select is((select count(*)::integer from public.notifications), 1, 'recipient reads only their own notifications');
select lives_ok(
  $$update public.notifications set read_at = now() where recipient_id = '50000000-0000-4000-8000-000000000001'$$,
  'recipient can mark notification as read'
);
select throws_ok(
  $$insert into public.notifications (department_id, recipient_id, event) values ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'forged')$$,
  '42501', null, 'authenticated user cannot create notifications'
);
select throws_ok(
  $$update public.notifications set email_status = 'sent' where recipient_id = '50000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'recipient cannot change email delivery state'
);
select throws_ok(
  $$delete from public.notifications where recipient_id = '50000000-0000-4000-8000-000000000001'$$,
  '42501', null, 'recipient cannot delete notification history'
);
select is((select email_status from public.notifications where recipient_id = '50000000-0000-4000-8000-000000000001'), 'pending', 'important events can be queued for email');

reset role;
set local role service_role;
select lives_ok(
  $$insert into public.notifications (department_id, recipient_id, event) values ('60000000-0000-4000-8000-000000000001', '50000000-0000-4000-8000-000000000001', 'system.event')$$,
  'server role can create notification records'
);

reset role;
select * from finish();
rollback;
