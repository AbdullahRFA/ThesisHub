begin;
\ir helpers/roles.psql
select plan(5);

select test_helpers.create_user('58000000-0000-4000-8000-000000000001', 'delivery@example.test');
insert into public.departments (id, name, code)
values ('68000000-0000-4000-8000-000000000001', 'Delivery Department', 'DELV');
insert into public.user_roles (user_id, role, department_id)
values ('58000000-0000-4000-8000-000000000001', 'student', '68000000-0000-4000-8000-000000000001');

insert into public.notifications(department_id, recipient_id, event, email_status, email_dedupe_key)
values ('68000000-0000-4000-8000-000000000001', '58000000-0000-4000-8000-000000000001', 'task.deadline_reminder', 'pending', 'reminder:task:1:student:3')
on conflict (email_dedupe_key) do nothing;
insert into public.notifications(department_id, recipient_id, event, email_status, email_dedupe_key)
values ('68000000-0000-4000-8000-000000000001', '58000000-0000-4000-8000-000000000001', 'task.deadline_reminder', 'pending', 'reminder:task:1:student:3')
on conflict (email_dedupe_key) do nothing;

select is((select count(*)::integer from public.notifications where email_dedupe_key='reminder:task:1:student:3'), 1, 'duplicate reminder insertion is idempotent');
set local role service_role;
select is((select count(*)::integer from public.claim_notification_emails(20)), 1, 'worker atomically claims one queued email');
select is((select email_status from public.notifications where email_dedupe_key='reminder:task:1:student:3'), 'sending', 'claimed email is marked sending');
select is((select email_attempts from public.notifications where email_dedupe_key='reminder:task:1:student:3'), 1, 'attempt count increments on claim');
select is((select count(*)::integer from public.claim_notification_emails(20)), 0, 'second job run cannot claim the already claimed notice');

reset role;
select * from finish();
rollback;
