create schema test_helpers;

create or replace function test_helpers.create_user(
  p_user_id uuid,
  p_email text,
  p_full_name text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into auth.users (
    id, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, aud, role
  ) values (
    p_user_id,
    p_email,
    '',
    pg_catalog.now(),
    '{}'::jsonb,
    pg_catalog.jsonb_build_object('full_name', p_full_name),
    'authenticated',
    'authenticated'
  );
end;
$$;

create or replace function test_helpers.assume_user(p_user_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform pg_catalog.set_config('request.jwt.claim.sub', p_user_id::text, true);
end;
$$;

revoke all on schema test_helpers from public, anon, authenticated;
revoke all on function test_helpers.create_user(uuid, text, text) from public, anon, authenticated;
revoke all on function test_helpers.assume_user(uuid) from public, anon;
grant usage on schema test_helpers to authenticated;
grant execute on function test_helpers.assume_user(uuid) to authenticated;
