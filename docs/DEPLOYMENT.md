# Deploying Gugu

This guide takes the app from your Mac to the internet: a Supabase project
(database, logins, server functions, scheduler) and a Cloudflare Pages site
(the app itself). Both are free. Follow the steps in order. Each step says
**where** a value goes and whether it is **secret**.

> Nothing here is done automatically. Do each step yourself, so you know
> what is running and where.

## Secret or public? (read this first)

| Value | Secret? | Lives in |
|---|---|---|
| Supabase project URL | Public | Cloudflare env var `VITE_SUPABASE_URL` |
| Supabase **publishable** key (`sb_publishable_…`) | Public (it is in the app anyway; RLS protects the data) | Cloudflare env var `VITE_SUPABASE_PUBLISHABLE_KEY` |
| VAPID **public** key | Public | Cloudflare env var `VITE_VAPID_PUBLIC_KEY` and Supabase secret |
| Supabase **secret** key (`sb_secret_…`) | **SECRET** | Supabase Vault only (step 6). Never in Cloudflare, never in Git |
| VAPID **private** key | **SECRET** | Supabase function secrets only (step 4) |
| Brevo API key | **SECRET** | Supabase function secrets only (step 4) |
| Database password | **SECRET** | Your password manager |

Anything starting with `VITE_` is copied **into the app** that every visitor
downloads, so only public values may go there.

---

## 1. Create the Supabase project

1. Sign up at <https://supabase.com> and create a new project called `gugu`.
2. **Region:** Supabase has no South African region. Pick the closest one
   offered (for example Frankfurt `eu-central-1` or London `eu-west-2`).
   **POPIA note:** this sends Grandma's health data outside South Africa.
   That is allowed with her consent, or when the other country has adequate
   protection (the EU does), but it is your decision as the responsible
   person. Tell Grandma where the data is kept.
3. Save the database password in a password manager.
4. In **Project Settings → API keys**, note the project URL, the
   publishable key and the secret key. Don't paste them anywhere yet.

## 2. Link your Mac to the project and create the tables

In the VS Code terminal, in the project folder:

```bash
npx supabase login                      # opens the browser once
npx supabase link --project-ref <ref>   # <ref> is in the project URL: https://<ref>.supabase.co
npx supabase db push                    # creates every table, rule and function
```

`db push` runs the files in `supabase/migrations/` in order. It's the same
SQL your local database and the 37 security tests use.

## 3. Login settings (Supabase dashboard → Authentication)

| Setting | Value | Why |
|---|---|---|
| Sign in / Providers → Email → **Confirm email** | **Off** | Owner approval is the gate (D11), and the free email service only sends a few emails an hour |
| Minimum password length | 10 | Matches the register page |
| Password requirements | Letters and digits | Matches the register page |
| URL Configuration → **Site URL** | `https://<your-site>.pages.dev` (from step 7) | Used in login links |
| Redirect URLs | `https://<your-site>.pages.dev/**` | |

## 4. Server secrets for the functions

Make the push-notification key pair (once):

```bash
node scripts/push-keys.mjs --env
```

It prints `VAPID_PUBLIC_KEY=…` and `VAPID_PRIVATE_KEY=…`. Copy them straight
into this command. Don't save them in a file:

```bash
npx supabase secrets set \
  VAPID_PUBLIC_KEY=<public> \
  VAPID_PRIVATE_KEY=<private> \
  VAPID_SUBJECT=mailto:<an email you read>
```

**Flag emails (optional but recommended).** Create a free account at
<https://www.brevo.com> (300 emails/day free), verify a sender address, make
an API key, then:

```bash
npx supabase secrets set BREVO_API_KEY=<key> ALERT_SENDER_EMAIL=<verified sender>
```

Without these, flags still appear on the dashboard; only the emails are
skipped. Flag emails never contain reading values, only "something needs
attention, open the dashboard".

## 5. Deploy the server functions

```bash
npx supabase functions deploy
```

This uploads everything in `supabase/functions/`. `supabase/config.jsonc`
tells Supabase which three functions are called without a login
(`redeem-invite`, `reminder-action`, `send-reminders`). Each of those checks
its own one-time code or secret key instead.

## 6. Turn on the reminder scheduler

The migration already created a job that runs every 5 minutes. It needs two
values from Vault (Supabase's encrypted secret store). In **SQL Editor**, run:

```sql
select vault.create_secret('https://<ref>.supabase.co', 'project_url');
select vault.create_secret('<your sb_secret_… key>', 'cron_secret_key');
```

Check that it runs (wait 10 minutes first):

```sql
select status, return_message, start_time
from cron.job_run_details order by start_time desc limit 5;
```

## 7. Publish the app on Cloudflare Pages

1. Sign up at <https://dash.cloudflare.com> → **Workers & Pages → Create →
   Pages → Connect to Git**, and choose the `gugu` GitHub repository.
2. Build settings:

   | Setting | Value |
   |---|---|
   | Framework preset | None (or Vite) |
   | Build command | `npm run build` |
   | Build output directory | `dist` |
   | Environment variable `NODE_VERSION` | `22` |
   | `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | your `sb_publishable_…` key |
   | `VITE_VAPID_PUBLIC_KEY` | the public key from step 4 |

3. Deploy. You get `https://<name>.pages.dev`. Go back to step 3 and set it
   as the Site URL.

`public/_headers` adds the security headers (HTTPS-only, no framing, a
Content Security Policy that only allows connections to Supabase), and
`public/_redirects` makes links like `/admin/readings` work.

> Every `git push` to `main` now redeploys automatically. Build on a
> branch, test, then merge.

## 8. Become the owner

1. Open `https://<name>.pages.dev/admin/register` and register yourself.
2. In Supabase **SQL Editor**, run once:

   ```sql
   select public.bootstrap_owner('<your email>', 'Gogo');
   ```

   This makes you the owner, creates Grandma's profile and adds the default
   schedule (07:00/08:00, 13:00/14:00, 20:00/21:00). It refuses to run a
   second time.
3. Sign in at `/admin`. Check the times on the **Reminders** page.

## 9. Set up Grandma's phone (Samsung A06)

Do this with the phone in your hand.

1. Phone: open **Chrome** and make sure it's up to date (Play Store).
2. Dashboard → **Patient & phone** → enter her email → **Show set-up QR code**.
3. Phone: scan the code with the camera, and open the link in Chrome. It says
   "This phone is ready".
4. Tap **Add to home screen**, then open Gugu **from the new icon**.
5. Tap **Turn on reminders** → **Allow**.
6. Samsung battery settings (otherwise reminders can arrive late):
   **Settings → Apps → Chrome → Battery → Unrestricted**. Also check
   **Settings → Battery → Background usage limits** and make sure Chrome is
   not in "Sleeping apps" or "Deep sleeping apps".
7. Dashboard → **Send reminder now**. The phone should show a notification
   within a minute.
8. Record a practice reading together, then use **I made a mistake** to
   remove it.

If the phone is lost: dashboard → **People** → Grandma → **Revoke access**.
The phone stops working at once. **Restore** and a new QR code set up the
replacement.

## 10. After launch

| When | What |
|---|---|
| Every month | Dashboard → Readings → last 365 days → **Export CSV**. Keep the file in a private place (not in Git). This is your backup (D15) |
| Every month | Supabase dashboard → check usage (database size, function calls) |
| When Tshivenda text arrives | `npm run i18n:import -- translations/ve.csv`, then commit and push |
| If reminders stop | Dashboard → Patient & phone → Phone status; then `cron.job_run_details` (step 6) and **Edge Functions → Logs** in Supabase |

### Free-tier facts to keep in mind (checked December 2026, may change)

- **Supabase Free:** 500 MB database (years of readings), 500k function calls
  per month (the scheduler uses about 9k), 2 projects. A free project that
  has **no activity for 7 days is paused**. The 5-minute scheduler and
  Grandma's daily use should keep it active, but check the dashboard
  weekly at first. A paused project is restored with one click, and no data
  is lost.
- **Free plan has no automatic backups you can download.** That's why the
  monthly CSV export matters.
- **Cloudflare Pages Free:** unlimited bandwidth, 500 builds per month.
- **Brevo Free:** 300 emails per day.

### What is not covered by this guide

- A custom domain (not needed; `pages.dev` is fine, D4).
- iPhones: reminders work on iOS 16.4+ only if the app was added to the home
  screen from Safari. Not tested.
