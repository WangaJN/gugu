# Project Progress

_Last updated: 2026-12-22 (M3)_

## Current phase

**Phase 2 — React foundations.** **Phase 3 — Grandma's interface.** M2 done. M3 (recording flow + first tests) built — awaiting your run-through and commit.

## Milestones

| # | Milestone | Status |
|---|---|---|
| M0 | Repo hygiene: one Git repo, `.gitignore`, README, this file | Done (commit 6cb86f0) |
| M1 | Vite + React + TypeScript scaffold, "Hello Gogo" component | Done (commit 2b4a631) |
| M2 | Grandma home screen (mock data) | Done (commit 4c8c8a7) |
| M3 | Recording flow + on-screen keypad (mock storage) | Built, not yet committed |
| M4 | History screen | |
| M5 | i18n: Tshivenda default for Grandma, English toggle | |
| M6 | Supabase schema + RLS + RLS tests | |
| M7 | Auth: phone setup via QR, admin register + owner approval, revoke | |
| M8 | Real save/load of readings | |
| M9 | Admin: dashboard, table, filters, corrections + audit, CSV export | |
| M10 | Admin: trends, missed-slot reports, flags | |
| M11 | PWA: manifest, icons, install, update prompt | |
| M12 | Offline outbox + sync status | |
| M13 | Push reminders (cron, de-duplication, snooze, quiet hours, manual "send reminder") | |
| M14 | Historical import (2013 records) with review screen | |
| M15 | Security/accessibility pass, deploy, backup routine | |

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
| D10 | Grandma can tap "I made a mistake" on the success screen for 10 minutes; this voids the reading (audited, never deleted) and lets her re-enter it. Later corrections go through the dashboard | Fixes the commonest error (typo) without a complicated edit screen |
| D11 | Admin access: email + password via one-time register page → account is **pending** until the owner approves | Owner controls who sees health data |
| D12 | Roles: **owner** (approve users, settings, schedules, corrections) and **caregiver** (view, export CSV, send a manual push reminder). Up to ~5 caregivers | Least privilege; can widen later |
| D13 | Reminders: normal Web Push notifications (no alarm-style) | Sufficient for now; native wrapper possible later |
| D14 | No target ranges yet. Flag system built now (missed readings, phone not syncing, notifications off); range flags activate once a clinician supplies ranges. Flags show on dashboard **and** email caregivers | Never invent medical thresholds |
| D15 | Backups: caregiver CSV export (no paid plan) | Zero cost |
| D16 | Health data never committed to Git (repo appears public); kept in ignored `private/` | Privacy / POPIA |
| D17 | Meal is not asked from Grandma; dashboard infers it by matching time to schedule (±90 min window, configurable) | Keeps her flow to before/after + number. The 2013 log shows meal times drifting by up to 2 hours |
| D18 | Custom on-screen keypad accepting `.` (and treating `,` as `.`) | The 2013 log itself contains "6,1"; phone keyboards vary |

## Open items / blockers

- **Venda translations:** need a fluent speaker to supply/verify text before Grandma uses the app (D8/D9).
- **Email for flags (D14):** needs an email-sending service. Supabase's built-in email is only for login emails. To investigate in Phase 7 (free options, sender-domain requirements).
- **POPIA:** Grandma's informed consent to be recorded; Supabase data likely stored outside South Africa — owner to accept knowingly.
- **Free-tier checks** to repeat before deploy (Supabase pause after 7 days inactivity, limits).

## Known bugs / limitations

- All text is English until M5 (`<html lang="en">` until then).
- Mock readings are fixed to "today" when the page loads.
- New readings are in memory only; a refresh forgets them (fixed in M8/M12).
- Keypad screen may need scrolling to reach NEXT on small phones / large text — check on A06.
- Icons (🍽️ before, ☕ after) to be checked with Gogo.
- Open question: does her meter ever show "HI"/"LO" instead of a number?

## Dependencies added

From Vite's official `react-ts` template (create-vite 9.4.2):

| Package | Kind | Purpose |
|---|---|---|
| react, react-dom | runtime | React itself, and drawing it in the browser |
| vite, @vitejs/plugin-react | dev | Dev server + build tool |
| typescript, @types/react, @types/react-dom, @types/node | dev | Type checking |
| oxlint | dev | Linter (spots likely mistakes) |
| vitest | dev | Unit tests (`npm test`) — added M3 |

## Important files

| File | Purpose |
|---|---|
| `.gitignore` | Files Git must never track (secrets, health data, build output) |
| `README.md` | Project overview and privacy rule |
| `PROGRESS.md` | This file — the project's memory between sessions |
| `package.json` | Scripts (`dev`, `build`, `lint`) and dependency list |
| `index.html` | The single page; React draws into `<div id="root">` |
| `src/main.tsx` | Entry point: mounts `<App />` |
| `src/App.tsx` | Top level: which screen is showing (state), passes data down |
| `src/types.ts` | Shapes of `Reading` and `ScheduleSlot` |
| `src/lib/time.ts` | Africa/Johannesburg time helpers (one place for time zones) |
| `src/lib/schedule.ts` | Which slots are done, next slot, labels (pure functions) |
| `src/hooks/useNow.ts` | Custom hook: current time, refreshed every 30 s |
| `src/mockData.ts` | Practice schedule + readings — delete when DB is connected |
| `src/components/` | `BigButton`, `Greeting`, `TodayChecklist`, `Keypad`, `ScreenHeading` |
| `src/screens/record/` | 4-step recording flow; `RecordScreen` is the state machine |
| `src/lib/readingInput.ts` | Keypad rules, validation, typo guard, formatting |
| `src/lib/id.ts` | Random reading ids (works on non-HTTPS test pages too) |
| `src/hooks/useSettled.ts` | Ignores double-tap "spill-over" onto the next screen |
| `src/**/*.test.ts` | Unit tests |
| `src/screens/` | `HomeScreen`, `ComingSoonScreen` (temporary) |
| `src/index.css` | Design tokens (rem sizes, colours) and base styles |
| `private/` (ignored) | Photo transcription and any real data — never committed |

## Concepts learned

- Git repository basics; why nested repositories cause problems.
- `.gitignore`: keeping secrets and health data out of version control.
- Node.js, npm, `package.json`, `node_modules`, Vite dev vs build.
- Components, JSX, props, `useState`, event handlers, re-rendering.
- Reusable components, `children`, optional props, composition.
- Lists with `.map()` and why `key` matters; conditional rendering (`? :`, `&&`).
- Derived data vs state; data flows down, events flow up (callback props).
- `useEffect` with cleanup; custom hooks; time zones with `Intl`.
- State machines for multi-step forms; controlled inputs; lifting state up.
- Immutable updates (`[...list, item]`, `.map`), updater functions.
- Discriminated unions (`{ ok: true } | { ok: false }`); `useRef` + focus management.
- Unit testing with Vitest (`describe`, `it`, `expect`, stubbing globals).

## Topics to practise

- `git status`, `git diff`, `git add`, `git commit`, `git log`.

## Next recommended task

Try the flow on the Samsung A06 (`npm run dev -- --host`), commit M3. Then
**M4**: reading history grouped by day (Today / Yesterday / date).
