-- =====================================================================
-- Migration 1: core tables
--
-- A MIGRATION is a numbered SQL file that changes the database. They run
-- in order, once each, so every copy of the database (your laptop, the
-- real project) ends up with exactly the same structure.
--
-- Conventions used below:
--   * `check (...)`  — the database itself refuses bad values, even if the
--                      app has a bug. The app validates too; this is the
--                      last line of defence.
--   * timestamptz    — a moment in time, stored in UTC. We convert to
--                      Africa/Johannesburg only when displaying.
--   * text + check   — used instead of Postgres enums: easier to change.
-- =====================================================================

-- Helper functions that the API must NOT expose live in a separate schema.
create schema if not exists private;

-- ---------------------------------------------------------------------
-- patients: the person whose readings we record (one for now).
-- ---------------------------------------------------------------------
create table public.patients (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(first_name) between 1 and 60),
  preferred_language text not null default 've' check (preferred_language in ('en', 've')),
  unit text not null default 'mmol/L' check (unit = 'mmol/L'),
  time_zone text not null default 'Africa/Johannesburg',
  -- How far (minutes) a reading may be from a scheduled time and still count.
  match_window_minutes int not null default 90 check (match_window_minutes between 15 and 240),
  -- Typo guard: asks Grandma to double-check. NOT a medical range.
  typo_guard_min numeric(4, 1) not null default 1.1 check (typo_guard_min > 0),
  typo_guard_max numeric(4, 1) not null default 33.3,
  -- Review range: ONLY from a healthcare professional. Empty = no range flags.
  review_range_low numeric(4, 1),
  review_range_high numeric(4, 1),
  review_range_source text check (char_length(review_range_source) <= 200),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (typo_guard_min < typo_guard_max),
  check (review_range_low is null or review_range_high is null or review_range_low < review_range_high),
  -- If any review range is set, we must record who supplied it.
  check (
    coalesce(review_range_low, review_range_high) is null
    or nullif(trim(review_range_source), '') is not null
  )
);

-- ---------------------------------------------------------------------
-- profiles: one row per login account (caregiver or Grandma).
-- Linked 1:1 to Supabase's own auth.users table.
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default '' check (char_length(display_name) <= 80),
  kind text not null check (kind in ('caregiver', 'patient')),
  -- New caregiver accounts wait as 'pending' until the owner approves them.
  status text not null default 'pending' check (status in ('pending', 'active', 'disabled')),
  created_at timestamptz not null default now(),
  status_changed_at timestamptz,
  status_changed_by uuid references auth.users (id)
);

-- ---------------------------------------------------------------------
-- patient_members: WHO may access WHICH patient, and in what ROLE.
-- This "join table" is what makes more patients/caregivers possible later.
-- ---------------------------------------------------------------------
create table public.patient_members (
  patient_id uuid not null references public.patients (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'caregiver', 'patient')),
  created_at timestamptz not null default now(),
  primary key (patient_id, user_id)
);
create index patient_members_user_idx on public.patient_members (user_id);

-- ---------------------------------------------------------------------
-- readings: the heart of the app.
-- ---------------------------------------------------------------------
create table public.readings (
  -- Created ON THE PHONE (not here) so an offline reading that is sent
  -- twice is recognised as the same reading, never duplicated.
  id uuid primary key,
  patient_id uuid not null references public.patients (id),
  value_mmol_l numeric(4, 1) not null check (value_mmol_l > 0),
  unit text not null default 'mmol/L' check (unit = 'mmol/L'),
  measurement_type text not null check (measurement_type in ('before', 'after')),
  -- Grandma isn't asked; a caregiver may fill it in. Null = not recorded.
  meal_type text check (meal_type in ('breakfast', 'lunch', 'dinner', 'other')),
  measured_at timestamptz not null, -- when it was taken (device clock)
  received_at timestamptz not null default now(), -- when the server got it
  created_by uuid not null default auth.uid() references auth.users (id),
  source text not null default 'app' check (source in ('app', 'caregiver', 'historical_import')),
  notes text check (char_length(notes) <= 500),
  status text not null default 'active' check (status in ('active', 'voided')),
  void_reason text check (char_length(void_reason) <= 300),
  -- Incremented on every change: lets us detect two people editing at once.
  version int not null default 1,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id)
);
create index readings_patient_time_idx on public.readings (patient_id, measured_at desc);

-- ---------------------------------------------------------------------
-- reading_audit: every insert and change to a reading, forever.
-- Written ONLY by the trigger below — no one can write to it directly.
-- ---------------------------------------------------------------------
create table public.reading_audit (
  id bigint generated always as identity primary key,
  reading_id uuid not null references public.readings (id),
  patient_id uuid not null references public.patients (id),
  action text not null check (action in ('insert', 'update')),
  old_row jsonb, -- null for inserts
  new_row jsonb not null,
  changed_by uuid references auth.users (id),
  changed_at timestamptz not null default now(),
  reason text
);
create index reading_audit_reading_idx on public.reading_audit (reading_id, changed_at);
create index reading_audit_patient_idx on public.reading_audit (patient_id, changed_at desc);

-- ---------------------------------------------------------------------
-- Schedule & reminders
-- ---------------------------------------------------------------------
create table public.schedule_slots (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner')),
  measurement_type text not null check (measurement_type in ('before', 'after')),
  local_time time not null, -- in the patient's time zone
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (patient_id, meal, measurement_type)
);

create table public.reminder_settings (
  patient_id uuid primary key references public.patients (id) on delete cascade,
  reminders_enabled boolean not null default true,
  snooze_minutes int not null default 15 check (snooze_minutes between 5 and 120),
  repeat_after_minutes int not null default 30 check (repeat_after_minutes between 5 and 240),
  max_repeats int not null default 1 check (max_repeats between 0 and 5),
  quiet_start time, -- e.g. 22:00 (both null = no quiet hours)
  quiet_end time, --   e.g. 06:00 (may wrap past midnight)
  last_manual_reminder_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id),
  check ((quiet_start is null) = (quiet_end is null))
);

-- One row per slot per day: was the reminder sent? snoozed? satisfied? missed?
-- This is what prevents duplicate reminders and powers "missed readings".
create table public.reminder_occurrences (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  slot_id uuid not null references public.schedule_slots (id) on delete cascade,
  local_date date not null,
  scheduled_for timestamptz not null,
  status text not null default 'pending'
    check (status in ('pending', 'sent', 'snoozed', 'satisfied', 'missed')),
  send_count int not null default 0,
  last_sent_at timestamptz,
  next_send_at timestamptz,
  reading_id uuid references public.readings (id),
  -- Hash of a one-off secret put in the (encrypted) push message, so the
  -- notification's SNOOZE button can act without Grandma being signed in
  -- inside the service worker.
  action_token_hash text,
  updated_at timestamptz not null default now(),
  unique (slot_id, local_date)
);
create index reminder_occurrences_patient_date_idx on public.reminder_occurrences (patient_id, local_date);

-- A browser's permission to receive push messages (one per phone/browser).
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_success_at timestamptz,
  last_error text,
  last_error_at timestamptz
);

-- One-time phone set-up codes. Only a HASH of the code is stored: someone
-- who reads this table still can't use it.
create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  token_hash text not null unique,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz
);

-- Things a caregiver should look at. Never shown to Grandma.
create table public.flags (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients (id) on delete cascade,
  kind text not null
    check (kind in ('missed_reading', 'outside_review_range', 'phone_not_syncing', 'notifications_off')),
  occurrence_id uuid references public.reminder_occurrences (id) on delete cascade,
  reading_id uuid references public.readings (id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  acknowledged_by uuid references auth.users (id),
  emailed_at timestamptz
);
-- These "partial unique indexes" stop the same flag being raised twice.
create unique index flags_one_per_occurrence on public.flags (occurrence_id) where occurrence_id is not null;
create unique index flags_one_per_reading on public.flags (reading_id, kind) where reading_id is not null;
create unique index flags_one_open_device_flag on public.flags (patient_id, kind)
  where acknowledged_at is null and kind in ('phone_not_syncing', 'notifications_off');
create index flags_patient_open_idx on public.flags (patient_id, created_at desc);

-- Health of Grandma's phone, reported by the app whenever it syncs.
create table public.device_status (
  user_id uuid primary key references auth.users (id) on delete cascade,
  patient_id uuid not null references public.patients (id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  last_sync_at timestamptz,
  pending_count int not null default 0,
  notification_permission text check (notification_permission in ('granted', 'denied', 'default', 'unsupported')),
  push_subscribed boolean not null default false,
  schedule_fetched_at timestamptz,
  app_version text check (char_length(app_version) <= 40),
  user_agent text check (char_length(user_agent) <= 300)
);

-- =====================================================================
-- Triggers: rules the database enforces automatically.
-- =====================================================================

-- When someone signs up, create their profile. Caregivers start 'pending'.
-- Grandma's account is created by a server function that sets
-- app_metadata.kind = 'patient' (users cannot set app_metadata themselves,
-- so nobody can sign up pretending to be the patient).
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_patient boolean := coalesce(new.raw_app_meta_data ->> 'kind', '') = 'patient';
begin
  insert into public.profiles (id, email, display_name, kind, status)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 80),
    case when is_patient then 'patient' else 'caregiver' end,
    case when is_patient then 'active' else 'pending' end
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Readings: the server decides who created it and when it arrived.
create function private.readings_before_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.received_at := now();
  new.created_by := coalesce(auth.uid(), new.created_by);
  new.version := 1;
  new.updated_at := now();
  new.updated_by := null;
  if new.source = 'app' then
    new.status := 'active';
    new.void_reason := null;
  end if;
  return new;
end;
$$;

create trigger readings_before_insert
  before insert on public.readings
  for each row execute function private.readings_before_insert();

-- Readings: some fields can never change after the fact.
create function private.readings_before_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.id <> old.id
     or new.patient_id <> old.patient_id
     or new.created_by <> old.created_by
     or new.received_at <> old.received_at
     or new.source <> old.source then
    raise exception 'This part of a reading cannot be changed';
  end if;
  new.version := old.version + 1;
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger readings_before_update
  before update on public.readings
  for each row execute function private.readings_before_update();

-- Readings: NEVER deleted (even by administrators). Void them instead.
create function private.readings_prevent_delete()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Readings are never deleted. Mark them as voided instead.';
end;
$$;

create trigger readings_prevent_delete
  before delete on public.readings
  for each row execute function private.readings_prevent_delete();

-- Readings: write the audit trail. `security definer` lets the trigger
-- write to reading_audit even though users cannot.
create function private.readings_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.reading_audit (reading_id, patient_id, action, old_row, new_row, changed_by, reason)
  values (
    new.id,
    new.patient_id,
    lower(tg_op),
    case when tg_op = 'UPDATE' then to_jsonb(old) end,
    to_jsonb(new),
    auth.uid(),
    nullif(current_setting('app.change_reason', true), '')
  );
  return null;
end;
$$;

create trigger readings_audit
  after insert or update on public.readings
  for each row execute function private.readings_audit();

-- Flag a reading outside the clinician's review range (if one is set).
create function private.readings_check_review_range()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  p public.patients%rowtype;
begin
  if new.status <> 'active' then
    return null;
  end if;
  select * into p from public.patients where id = new.patient_id;
  if (p.review_range_low is not null and new.value_mmol_l < p.review_range_low)
     or (p.review_range_high is not null and new.value_mmol_l > p.review_range_high) then
    insert into public.flags (patient_id, kind, reading_id, details)
    values (new.patient_id, 'outside_review_range', new.id,
            jsonb_build_object('range_source', p.review_range_source))
    on conflict do nothing;
  end if;
  return null;
end;
$$;

create trigger readings_check_review_range
  after insert or update of value_mmol_l, status on public.readings
  for each row execute function private.readings_check_review_range();

-- Keep updated_at honest on settings tables.
create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger patients_touch before update on public.patients
  for each row execute function private.touch_updated_at();
create trigger schedule_slots_touch before update on public.schedule_slots
  for each row execute function private.touch_updated_at();
create trigger reminder_settings_touch before update on public.reminder_settings
  for each row execute function private.touch_updated_at();
create trigger reminder_occurrences_touch before update on public.reminder_occurrences
  for each row execute function private.touch_updated_at();
