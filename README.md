# Gugu — Blood Sugar Tracker

A simple, installable web app (PWA) for recording blood sugar readings,
with a separate caregiver dashboard.

- **Grandma's app** (phone): record a reading in four taps, see history,
  get reminders. Tshivenda by default, English available.
- **Caregiver dashboard** (desktop, English): readings, trends, reminders,
  missed entries, CSV export, audit history.

> This is a tracking tool only. It does not diagnose, give medical advice
> or suggest treatment changes.

## Status

Planning complete. See [PROGRESS.md](PROGRESS.md) for the current phase,
decisions and next steps.

## Privacy rule

This repository may be public. **Never commit health data, photos of
records, exports or secrets.** Keep them in the `private/` folder, which
Git ignores (see `.gitignore`).

## Planned stack

React + TypeScript (Vite) · Supabase (Postgres, Auth, RLS, Edge Functions,
Cron) · Cloudflare Pages · Web Push · react-i18next
