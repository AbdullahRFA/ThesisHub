alter table public.notifications
  drop constraint notifications_email_status_check,
  add constraint notifications_email_status_check check (email_status in ('pending', 'sending', 'sent', 'failed', 'not_required')),
  add column email_next_attempt_at timestamptz not null default now(),
  add column email_claimed_at timestamptz,
  add column email_dedupe_key text unique;

create index notifications_email_ready_idx
  on public.notifications (email_next_attempt_at, created_at)
  where email_status in ('pending', 'failed');

create or replace function public.claim_notification_emails(p_limit integer default 20)
returns table (id uuid, recipient_id uuid, event text, email_attempts integer)
language plpgsql security definer set search_path = '' as $$
begin
  if p_limit < 1 or p_limit > 50 then
    raise exception 'invalid email batch size' using errcode = '22023';
  end if;

  return query
    with candidates as (
      select n.id
      from public.notifications n
      where (n.email_status in ('pending', 'failed') and n.email_next_attempt_at <= pg_catalog.now() and n.email_attempts < 8)
        or (n.email_status = 'sending' and n.email_claimed_at < pg_catalog.now() - interval '15 minutes')
      order by n.email_next_attempt_at, n.created_at
      limit p_limit
      for update skip locked
    ), claimed as (
      update public.notifications n
      set email_status = 'sending', email_claimed_at = pg_catalog.now(), email_attempts = n.email_attempts + 1
      from candidates c where n.id = c.id
      returning n.id, n.recipient_id, n.event, n.email_attempts
    )
    select claimed.id, claimed.recipient_id, claimed.event, claimed.email_attempts from claimed;
end;
$$;

revoke all on function public.claim_notification_emails(integer) from public, anon, authenticated;
grant execute on function public.claim_notification_emails(integer) to service_role;
