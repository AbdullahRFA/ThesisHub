-- Before running this script, enable pg_cron, pg_net, and Vault in Supabase,
-- then create thesishub_app_url and thesishub_cron_secret in Vault as documented
-- in supabase/README.md. Stable job names make re-running this script safe.
select cron.schedule(
  'thesishub-notification-emails', '* * * * *',
  $$ select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'thesishub_app_url') || '/api/jobs/deliver-notifications',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'thesishub_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  ); $$
);

select cron.schedule(
  'thesishub-deadline-reminders', '* * * * *',
  $$ select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'thesishub_app_url') || '/api/jobs/reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'thesishub_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  ); $$
);

select cron.schedule(
  'thesishub-scan-files', '*/5 * * * *',
  $$ select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'thesishub_app_url') || '/api/jobs/scan-files',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'thesishub_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 120000
  ); $$
);
