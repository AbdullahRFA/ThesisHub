# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Private file scanning (Feature 04)

All objects are uploaded to the private `thesis-private` bucket. The app issues
short-lived signed upload URLs, verifies the stored bytes and declared type,
then marks an object `pending_scan`. Downloads are available only after a
ClamAV daemon returns a clean result. If ClamAV is missing or unreachable, the
file remains blocked and the retry job records a scanner error.

### Run ClamAV locally

Install ClamAV using the package manager for your OS, start `clamd`, and make
its TCP listener reachable only from your development machine. For macOS with
Homebrew, install `clamav`, initialize signatures with `freshclam`, configure
`clamd.conf` to listen on `127.0.0.1:3310`, then start `clamd` in a terminal.
Set `CLAMAV_HOST=127.0.0.1` and `CLAMAV_PORT=3310` in `.env.local` and start
Next.js. Refresh signatures regularly with `freshclam`. Do not expose the
ClamAV TCP port to the public internet.

For a disposable local scanner, run ClamAV in Docker with TCP port 3310 bound
to loopback only, mount a persistent signature database volume, and set the
same two variables:

```sh
docker volume create thesishub-clamav-db
docker run -d --name thesishub-clamav \
  -p 127.0.0.1:3310:3310 \
  -v thesishub-clamav-db:/var/lib/clamav \
  clamav/clamav:stable
docker logs -f thesishub-clamav
```

Wait for signatures and the daemon to finish starting before uploading. The
official image listens on TCP 3310, but its protocol does not authenticate or
encrypt clients, so keep the port bound to loopback locally.

### Run ClamAV on a server

Install ClamAV and its signature updater on a private VM/container in the same
private network as the app's scan worker. Configure `clamd` to listen on a
private interface, restrict inbound port 3310 to the app worker's network
security group, and run `freshclam` on a regular schedule. Set `CLAMAV_HOST`
and `CLAMAV_PORT` in the server's secret environment. Never expose the daemon
to the public internet or send uploads to public scanning sites. Vercel's
serverless environment cannot reach a daemon bound to a developer machine; use
a private reachable scanner service/worker or run the app and daemon in the
same private network, then verify the network path before accepting real
uploads. Do not make port 3310 public to let a Vercel function reach it.

The scanner uses ClamAV's `INSTREAM` protocol. For scheduled retries, deploy
the app with a random `CRON_SECRET`, enable Supabase `pg_cron`, `pg_net` and
Vault, and keep the app URL and cron secret in Vault. Schedule a five-minute
POST to `/api/jobs/scan-files` with `Authorization: Bearer <CRON_SECRET>`.
Supabase Cron invokes the secret-protected route; Vercel Hobby cron is not used
for frequent jobs. Do not put the secret in a committed migration or SQL job
body. A role able to inspect `pg_net`'s request queue may see headers while a
request is queued, so restrict database access appropriately.

Example setup (run in the Supabase SQL editor after enabling the extensions;
replace the values directly in the Vault calls and keep them out of Git):

```sql
select vault.create_secret('https://YOUR-APP-DOMAIN', 'thesishub_app_url');
select vault.create_secret('YOUR_CRON_SECRET', 'thesishub_cron_secret');

select cron.schedule(
  'thesishub-scan-files',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'thesishub_app_url') || '/api/jobs/scan-files',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'thesishub_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
  $$
);
```

The scanner uses ClamAV's [INSTREAM protocol](https://docs.clamav.net/manual/Usage/ClamdProtocol.html).
See the [official Docker image notes](https://github.com/Cisco-Talos/clamav/blob/main/README.Docker.md)
for the daemon's container ports and TCP exposure guidance.
