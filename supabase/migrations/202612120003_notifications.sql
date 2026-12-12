create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  department_id uuid not null references public.departments(id) on delete restrict,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  event text not null check (length(event) between 1 and 120),
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  email_status text not null default 'not_required'
    check (email_status in ('pending', 'sent', 'failed', 'not_required')),
  email_attempts integer not null default 0 check (email_attempts >= 0),
  email_last_error text,
  email_queued_at timestamptz,
  email_sent_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_recipient_created_idx
  on public.notifications (recipient_id, created_at desc);
create index notifications_email_queue_idx
  on public.notifications (email_queued_at, created_at)
  where email_status in ('pending', 'failed');

alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated, service_role;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, update on public.notifications to service_role;

create policy notifications_read_recipient on public.notifications
  for select to authenticated
  using (recipient_id = (select auth.uid()));

create policy notifications_mark_read on public.notifications
  for update to authenticated
  using (recipient_id = (select auth.uid()))
  with check (recipient_id = (select auth.uid()));

create policy notifications_read_service on public.notifications
  for select to service_role
  using (true);
create policy notifications_insert_service on public.notifications
  for insert to service_role
  with check (true);
create policy notifications_update_service on public.notifications
  for update to service_role
  using (true)
  with check (true);

