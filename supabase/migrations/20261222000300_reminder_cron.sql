-- =====================================================================
-- Migration 3: run the reminder function every 5 minutes.
--
-- pg_cron  = a timer inside Postgres ("every 5 minutes, run this SQL").
-- pg_net   = lets that SQL make an HTTP request (to our Edge Function).
-- Vault    = encrypted storage for the two values the request needs:
--            'project_url' and 'cron_secret_key'. They are NOT in this file
--            (this file is in Git). You add them once per environment —
--            see docs/DEPLOYMENT.md and scripts/local-cron-secrets.sh.
-- If the secrets are missing, the job simply fails harmlessly every
-- 5 minutes until they are added.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'send-reminders-every-5-minutes',
  '*/5 * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url')
           || '/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret_key')
    ),
    body := jsonb_build_object('triggered_at', now()),
    timeout_milliseconds := 30000
  ) as request_id;
  $$
);
