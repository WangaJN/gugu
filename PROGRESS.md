# Project Progress

_Last updated: 2026-12-22 (M4–M15 built; ready to deploy)_

## Current phase

**Phase 9–10: testing and deployment.** Every feature is built and runs
locally against a private Supabase in Docker. Next: commit, deploy following
[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), then test on the Samsung A06.

## Milestones

| # | Milestone | Status |
|---|---|---|
| M0 | Repo hygiene: one Git repo, `.gitignore`, README, this file | Done (6cb86f0) |
| M1 | Vite + React + TypeScript scaffold | Done (2b4a631) |
| M2 | Grandma home screen | Done (4c8c8a7) |
| M3 | Recording flow + keypad + first tests | Done (4df99b7) |
| M4 | History screen (Today / Yesterday / date) | Built |
| M5 | i18n: Tshivenda default for Grandma, English toggle | Built — **Tshivenda text still needed** |
| M6 | Supabase schema + RLS + 37 security tests | Built, tests pass |
| M7 | Phone set-up QR, admin register + owner approval, revoke/restore | Built, tests pass |
| M8 | Real save/load of readings | Built |
| M9 | Admin dashboard, readings table, filters, corrections + audit, CSV export | Built |
| M10 | Trends charts, recording consistency, flags | Built |
| M11 | PWA: manifest, icons, install button, update prompt | Built |
| M12 | Offline outbox + sync status | Built |
| M13 | Push reminders: cron, de-duplication, snooze, quiet hours, repeat, manual "send reminder" | Built; real push **untested until deployed (needs HTTPS + a phone)** |
| M14 | Historical import with review screen | Built (import of the 2013 CSV not done — your decision) |
| M15 | Security/accessibility pass, deployment guide, backup routine | Guide written; deploy awaits your go-ahead |

## How to run things

| Command | What it does |
|---|---|
| `npm run dev` | App at http://localhost:5173 (Grandma at `/`, caregivers at `/admin`) |
| `npm test` | 56 unit + component tests (no database needed) |
| `npm run db:start` / `db:stop` | Start/stop local Supabase in Docker |
| `npm run db:test` | 37 database security tests (RLS, roles, audit, no deletes) |
| `npm run functions:serve` | Run the server functions locally (keep it open) |
| `npm run test:integration` | **Wipes the local database**, then 17 end-to-end tests (QR set-up, approval, revoke, reminders) |
| `npm run lint` / `npx tsc -b` / `npm run build` | Linter, type check, production build |
| `npm run i18n:report` | Lists untranslated Tshivenda text into `translations/ve-todo.csv` |
| `bash scripts/local-setup.sh` | First-time local setup (writes `.env.local` and local secrets; never overwrites) |

## Decisions (architecture & product)

| # | Decision | Why |
|---|---|---|
| D1 | One React app: Grandma at `/`, caregivers at `/admin` (lazy-loaded) | One codebase/deploy; Grandma's phone never downloads admin code |
| D2 | TypeScript, introduced gently | Catches data-shape mistakes early; learner agreed |
| D3 | Supabase (Postgres, Auth, RLS, Edge Functions, Cron) | One free service for DB, login, server code and scheduling |
| D4 | Cloudflare Pages, free `*.pages.dev` domain | Unlimited static bandwidth, no commercial restriction, SA edge locations |
| D5 | Grandma's device: Samsung Galaxy A06, Chrome; owner sets it up in person | Known target for testing push/battery behaviour |
| D6 | Grandma gets her own email account (created by owner) for her Supabase login | Standard auth; she never types it — setup is via one-time QR |
| D7 | No PIN in Grandma's app; phone screen lock is the protection | Avoids lock-outs |
| D8 | Grandma's app defaults to **Tshivenda**, English selectable; admin dashboard English | Her first language; caregivers prefer English |
| D9 | Venda text is never invented: placeholders marked `[VE-TODO]` until a fluent speaker verifies | Accuracy and respect for the language |
| D10 | Grandma can tap "I made a mistake" on the success screen; this voids the reading (audited, never deleted) and lets her re-enter it. The server allows this only for her own app readings, within 24 h. Later corrections go through the dashboard (owner, with a reason) | Fixes the commonest error (typo) without a complicated edit screen |
| D11 | Admin access: email + password via one-time register page → account is **pending** until the owner approves | Owner controls who sees health data |
| D12 | Roles: **owner** (approve users, settings, schedules, corrections) and **caregiver** (view, export CSV, send a manual push reminder). Up to ~5 caregivers | Least privilege; can widen later |
| D13 | Reminders: normal Web Push notifications (no alarm-style) | Sufficient for now; native wrapper possible later |
| D14 | No target ranges yet. Flag system built now (missed readings, phone not syncing, notifications off); range flags activate once a clinician supplies ranges. Flags show on dashboard **and** email caregivers | Never invent medical thresholds |
| D15 | Backups: caregiver CSV export (no paid plan) | Zero cost |
| D16 | Health data never committed to Git (repo appears public); kept in ignored `private/` | Privacy / POPIA |
| D17 | Meal is not asked from Grandma; dashboard infers it by matching time to schedule (±90 min window, configurable) | Keeps her flow to before/after + number. The 2013 log shows meal times drifting by up to 2 hours |
| D18 | Custom on-screen keypad accepting `.` (and treating `,` as `.`) | The 2013 log itself contains "6,1"; phone keyboards vary |
| D19 | Changes to readings only through database functions (`correct_reading`, `set_reading_status`, `void_my_reading`) with a version number; a trigger writes every change to `reading_audit`; deletes are blocked by a trigger | Health records are never silently overwritten; two people editing at once get "changed by someone else" instead of losing an edit |
| D20 | Phone set-up code goes after `#` in the URL (`/setup#t=…`): 256-bit, stored only as a SHA-256 hash, single-use, 15-minute expiry | The part after `#` is never sent to any server or log |
| D21 | Offline-first: readings go to an IndexedDB "outbox" first, with an id made on the phone; sync uses "insert, ignore duplicates" | A reading sent twice is stored once; nothing is lost when offline |
| D22 | Reminders: Supabase Cron every 5 min → `send-reminders` function → Web Push. One "occurrence" per slot per day tracks pending/sent/snoozed/satisfied/missed | No duplicate reminders; a reading already taken cancels the reminder; missed ones become flags |
| D23 | Flag emails via Brevo free tier (300/day), optional; emails never contain reading values | Email notification for caregivers without leaking health data |
| D24 | Typo guard (1.1–33.3 mmol/L, editable) only asks Grandma to double-check; it is **not** a medical range | Catches keypad slips without inventing thresholds |

## Open items / blockers

- **Tshivenda translations (D8/D9):** 0 of 84 texts translated. Until then
  Grandma's app shows English even with Tshivenda selected. Run
  `npm run i18n:report` and give `translations/ve-todo.csv` to a fluent speaker.
- **POPIA:** Grandma's informed consent; data stored outside South Africa
  (DEPLOYMENT.md step 1). Not a legal assessment.
- **Real push notifications** can only be tested after deploying (HTTPS) on
  the A06, including Samsung battery settings.
- **Historical 2013 records:** transcription is in `private/` (3 rows need
  checking against the photo). Import via dashboard → Import when you decide.
- **Supabase free-tier pause** after 7 days without activity — watch it
  for the first weeks.

## Known bugs / limitations

- Lint: 4 warnings remain, all reviewed and accepted:
  - two "setState in effect": loading flags in `useAsync` and start-up;
  - two "fast refresh" notes: affect development only.
- `npm audit`: 4 moderate issues in `glob`/`minimatch`, used only by the
  PWA build tool on your Mac. They are not in the app.
- Dashboard "Missed" for slots before the phone was set up on day one.
- Keypad screen may need scrolling on small phones with large text. Check on A06.
- Open question: does her meter ever show "HI"/"LO"? Not recordable yet.
- iPhone not tested.

## Bugs caught by tests (worth remembering)

1. Grandma's random password was 86 characters; bcrypt allows 72 → phone
   set-up failed. (Integration test.)
2. Grandma's account was created as a *pending caregiver*: Supabase adds
   `app_metadata` after the sign-up trigger runs. (Integration test.)
3. `created_by <> auth.uid()` lets NULL through; fixed with `is distinct from`. (Code review.)
4. Readings sorted as text: `…Z` and `…+00:00` sort wrongly. Now sorted by time. (Unit test.)
5. Grandma's phone would have downloaded 560 KB of dashboard code; now
   excluded from the offline cache. (Build output.)

## Dependencies

| Package | Kind | Purpose |
|---|---|---|
| react, react-dom | runtime | React |
| react-router | runtime | Pages/URLs (`/`, `/setup`, `/admin/...`) |
| @supabase/supabase-js | runtime | Talk to the database and logins |
| i18next, react-i18next | runtime | Translations |
| idb | runtime | Simple IndexedDB (offline outbox) |
| recharts | runtime (dashboard only) | Charts |
| qrcode | runtime (dashboard only) | Phone set-up QR code |
| vite, @vitejs/plugin-react, typescript, oxlint | dev | Build, types, lint |
| vite-plugin-pwa, workbox-* | dev/build | Service worker + offline cache |
| vitest, jsdom, @testing-library/* | dev | Tests |
| supabase (CLI) | dev | Local database, migrations, deploy |
| @types/* | dev | Type information |

Server functions (Deno) import: `@supabase/server`, `@supabase/supabase-js`, `web-push`.

## Important files

| Path | Purpose |
|---|---|
| `src/main.tsx` | Routes: `/` Grandma, `/setup` phone set-up, `/admin/*` dashboard (lazy) |
| `src/patient/` | Grandma's app: `PatientApp`, `usePatientData` (load/save/sync), screens, components |
| `src/admin/` | Dashboard: `AdminApp` (routes + protected routes), `auth.tsx`, `data.ts` (all queries), `pages/` |
| `src/lib/` | Pure logic with tests: time, schedule, readingInput, history, csv, importRecords, stats |
| `src/offline/` | IndexedDB outbox, merge, sync |
| `src/pwa/`, `src/sw.ts` | Install, push subscription, service worker |
| `src/i18n/` | Translation setup and `locales/en|ve/patient.json` |
| `supabase/migrations/` | The database: tables, triggers, RLS, functions, cron |
| `supabase/functions/` | Server code: invites, access, reminders |
| `supabase/tests/database/` | pgTAP security tests |
| `tests/integration/` | End-to-end tests against local Supabase |
| `docs/DEPLOYMENT.md` | Step-by-step deployment |
| `public/_headers`, `public/_redirects` | Security headers and routing for Cloudflare Pages |
| `private/` (ignored) | Real data — never committed |

## Concepts learned (so far, with you)

- Git basics; `.gitignore`; why secrets and health data stay out of Git.
- Node, npm, Vite; components, JSX, props, state, events, re-rendering.
- Lists and keys; conditional rendering; lifting state; state machines.
- `useEffect` with cleanup; custom hooks; time zones with `Intl`.
- Unit testing with Vitest.

## To learn next (during testing & deployment)

- Reading a test: unit vs component vs database vs end-to-end.
- Row Level Security: how the database decides who sees what.
- Async JavaScript: `async`/`await`, promises, error handling (`usePatientData`).
- Routing and protected routes (`AdminApp.tsx`).
- Service workers, offline cache and push (`sw.ts`).
- Environment variables: public vs secret (DEPLOYMENT.md table).

## Next recommended task

Review and commit, then deploy together following docs/DEPLOYMENT.md, starting with step 1.
