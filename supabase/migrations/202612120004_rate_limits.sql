create table private.rate_limit_counters (
  subject_hash text not null check (subject_hash ~ '^[0-9a-f]{64}$'),
  scope text not null check (length(scope) between 1 and 100),
  window_started_at timestamptz not null,
  hit_count integer not null check (hit_count > 0),
  primary key (subject_hash, scope)
);

create index rate_limit_counters_window_idx
  on private.rate_limit_counters (window_started_at);

alter table private.rate_limit_counters enable row level security;
revoke all on private.rate_limit_counters from public, anon, authenticated, service_role;

create or replace function public.consume_rate_limit(
  p_subject_hash text,
  p_scope text,
  p_max_requests integer,
  p_window_seconds integer
)
returns table (allowed boolean, remaining integer, retry_after integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_window_start timestamptz;
  v_count integer;
begin
  if p_subject_hash is null or p_subject_hash !~ '^[0-9a-f]{64}$'
    or p_scope is null or length(p_scope) not between 1 and 100
    or p_max_requests not between 1 and 100000
    or p_window_seconds not between 1 and 86400 then
    raise exception 'invalid rate limit arguments' using errcode = '22023';
  end if;

  v_window_start := to_timestamp(
    floor(extract(epoch from v_now) / p_window_seconds) * p_window_seconds
  );

  insert into private.rate_limit_counters as current_counter (
    subject_hash, scope, window_started_at, hit_count
  ) values (
    p_subject_hash, p_scope, v_window_start, 1
  )
  on conflict (subject_hash, scope) do update
    set window_started_at = excluded.window_started_at,
        hit_count = case
          when current_counter.window_started_at = excluded.window_started_at
          then current_counter.hit_count + 1
          else 1
        end
  returning current_counter.hit_count into v_count;

  if random() < 0.01 then
    delete from private.rate_limit_counters
    where window_started_at < v_now - interval '1 day';
  end if;

  return query select
    v_count <= p_max_requests,
    greatest(0, p_max_requests - v_count),
    greatest(1, ceil(extract(epoch from (v_window_start + make_interval(secs => p_window_seconds) - v_now)))::integer);
end;
$$;

revoke all on function public.consume_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, text, integer, integer) to service_role;

