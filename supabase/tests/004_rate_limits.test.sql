begin;
select plan(5);

set local role service_role;
select is(
  (select allowed from public.consume_rate_limit('70000000000040008000000000000001'::text || repeat('a', 32), 'test.login', 2, 60)),
  true,
  'first hit is allowed'
);
select is(
  (select remaining from public.consume_rate_limit(repeat('b', 64), 'test.login', 2, 60)),
  1,
  'first hit returns remaining capacity'
);
select is(
  (select remaining from public.consume_rate_limit(repeat('b', 64), 'test.login', 2, 60)),
  0,
  'second hit consumes the configured limit'
);
select is(
  (select allowed from public.consume_rate_limit(repeat('b', 64), 'test.login', 2, 60)),
  false,
  'hits above the limit are blocked'
);
reset role;

set local role authenticated;
select throws_ok(
  $$select * from public.consume_rate_limit(repeat('c', 64), 'test.login', 2, 60)$$,
  '42501', null, 'authenticated users cannot consume or mutate rate limit buckets'
);

reset role;
select * from finish();
rollback;
