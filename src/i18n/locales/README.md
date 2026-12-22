# Translations

- `en/patient.json` — English text for Grandma's app (complete).
- `ve/patient.json` — **Tshivenda. Only verified translations go here.**
  Any key missing from this file falls back to English automatically.

We never invent or machine-translate Tshivenda. To translate:

1. `npm run i18n:report` — shows how much is translated and writes
   `translations/ve-todo.csv` (key, English, Tshivenda columns).
2. A fluent Tshivenda speaker fills in the Tshivenda column (Excel or
   Google Sheets are fine — keep it as CSV).
3. `npm run i18n:import translations/ve-todo.csv` — copies the filled-in
   rows into `ve/patient.json`. Review the diff with `git diff` before
   committing.

Keep `{{name}}`-style placeholders exactly as they are in the translation.

Notification wording lives separately in
`supabase/functions/_shared/messages.ts` (the `ve` section) — translate
those too, then redeploy the functions.
