#!/bin/sh
# One-time set-up of LOCAL development secrets (your laptop only).
# Run after `npm run db:start`. Safe to re-run: it won't overwrite files
# that already exist.
#
# Creates:
#   .env.local                 — public values for the app (Vite)
#   supabase/functions/.env    — secrets for local Edge Functions
# and stores the reminder job's two Vault secrets in the local database.
# All of these files are ignored by Git.

set -e
cd "$(dirname "$0")/.."

STATUS=$(npx supabase status -o env 2>/dev/null)
value() { echo "$STATUS" | grep "^$1=" | sed -n 1p | cut -d= -f2- | tr -d '"'; }

API_URL=$(value API_URL)
PUBLISHABLE_KEY=$(value PUBLISHABLE_KEY)
SECRET_KEY=$(value SECRET_KEY)

if [ -z "$API_URL" ]; then
  echo "Local Supabase isn't running. Start it with: npm run db:start"
  exit 1
fi

if [ ! -f supabase/functions/.env ]; then
  KEYS=$(node scripts/push-keys.mjs --env)
  {
    echo "# Local Edge Function secrets (ignored by Git)"
    echo "$KEYS"
    echo "VAPID_SUBJECT=mailto:local-dev@example.com"
    echo "# Optional email alerts (Brevo). Leave empty locally."
    echo "BREVO_API_KEY="
    echo "ALERT_SENDER_EMAIL="
  } > supabase/functions/.env
  echo "Wrote supabase/functions/.env"
fi

if [ ! -f .env.local ]; then
  PUBLIC_VAPID=$(grep '^VAPID_PUBLIC_KEY=' supabase/functions/.env | cut -d= -f2-)
  {
    echo "# Local app settings (ignored by Git). Public values only."
    echo "VITE_SUPABASE_URL=$API_URL"
    echo "VITE_SUPABASE_PUBLISHABLE_KEY=$PUBLISHABLE_KEY"
    echo "VITE_VAPID_PUBLIC_KEY=$PUBLIC_VAPID"
  } > .env.local
  echo "Wrote .env.local"
fi

# Vault secrets for the 5-minute reminder job. Inside Docker, the database
# reaches the API gateway by its container name, not 127.0.0.1.
docker exec -i supabase_db_gugu psql -U postgres -d postgres -q <<SQL
delete from vault.secrets where name in ('project_url', 'cron_secret_key');
select vault.create_secret('http://supabase_kong_gugu:8000', 'project_url');
select vault.create_secret('$SECRET_KEY', 'cron_secret_key');
SQL
echo "Stored local Vault secrets for the reminder job."
