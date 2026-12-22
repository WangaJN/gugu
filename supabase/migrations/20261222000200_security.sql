-- =====================================================================
-- Migration 2: security — permissions, Row Level Security (RLS), and the
-- only approved ways to change sensitive data (RPC functions).
--
-- Two layers protect every table:
--   1. GRANTs   — which KINDS of action a role may attempt at all
--                 (e.g. signed-in users may SELECT readings, never DELETE).
--   2. POLICIES — which ROWS that action applies to
--                 (e.g. only readings of a patient you are a member of).
--
-- Roles: `anon` = not signed in, `authenticated` = signed in,
--        `service_role` = our server functions (bypasses RLS; never in the app).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Start from "nothing allowed", then grant explicitly.
-- ---------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema private to authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant select on
  public.patients,
  public.profiles,
  public.patient_members,
  public.readings,
  public.reading_audit,
  public.schedule_slots,
  public.reminder_settings,
  public.reminder_occurrences,
  public.push_subscriptions,
  public.invitations,
  public.flags,
  public.device_status
to authenticated;

grant insert on public.readings to authenticated; -- RLS decides who
grant update (first_name, preferred_language, match_window_minutes, typo_guard_min, typo_guard_max,
              review_range_low, review_range_high, review_range_source)
  on public.patients to authenticated; -- RLS: owner only. Note: not time_zone/unit.
grant insert, update, delete on public.schedule_slots to authenticated; -- owner only
grant update (reminders_enabled, snooze_minutes, repeat_after_minutes, max_repeats, quiet_start, quiet_end)
  on public.reminder_settings to authenticated; -- owner only

-- ---------------------------------------------------------------------
-- 2. Helper functions used by the policies.
-- `security definer` = runs with the function owner's rights, so it can
-- look up memberships without the policies calling themselves in a loop.
-- `set search_path = ''` = every name is fully written out (public.x),
-- which blocks a known trick for hijacking security definer functions.
-- ---------------------------------------------------------------------

-- My role for a patient, or null. Disabled/pending accounts get null.
create function private.my_role(p_patient_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role
  from public.patient_members m
  join public.profiles p on p.id = m.user_id
  where m.patient_id = p_patient_id
    and m.user_id = (select auth.uid())
    and p.status = 'active'
$$;

create function private.has_role(p_patient_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.my_role(p_patient_id) = any (p_roles), false)
$$;

-- Is the signed-in user an active owner of any patient?
create function private.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.patient_members m
    join public.profiles p on p.id = m.user_id
    where m.user_id = (select auth.uid()) and m.role = 'owner' and p.status = 'active'
  )
$$;

-- May I see this person's profile (name/email)? Yourself; owners see
-- everyone (to approve sign-ups); caregivers see fellow members.
create function private.can_see_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_profile_id = (select auth.uid())
    or private.is_owner()
    or exists (
      select 1 from public.patient_members m
      where m.user_id = p_profile_id
        and private.has_role(m.patient_id, array['owner', 'caregiver'])
    )
$$;

grant execute on function
  private.my_role(uuid),
  private.has_role(uuid, text[]),
  private.is_owner(),
  private.can_see_profile(uuid)
to authenticated;

-- ---------------------------------------------------------------------
-- 3. Row Level Security: switched ON for every table. With RLS on and no
-- matching policy, the answer is always "no rows".
-- ---------------------------------------------------------------------
alter table public.patients enable row level security;
alter table public.profiles enable row level security;
alter table public.patient_members enable row level security;
alter table public.readings enable row level security;
alter table public.reading_audit enable row level security;
alter table public.schedule_slots enable row level security;
alter table public.reminder_settings enable row level security;
alter table public.reminder_occurrences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.invitations enable row level security;
alter table public.flags enable row level security;
alter table public.device_status enable row level security;

-- patients
create policy "members can view their patient" on public.patients
  for select to authenticated
  using (private.has_role(id, array['owner', 'caregiver', 'patient']));
create policy "owner can update patient settings" on public.patients
  for update to authenticated
  using (private.has_role(id, array['owner']))
  with check (private.has_role(id, array['owner']));

-- profiles
create policy "see allowed profiles" on public.profiles
  for select to authenticated
  using (private.can_see_profile(id));

-- patient_members
create policy "see own and fellow memberships" on public.patient_members
  for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role(patient_id, array['owner', 'caregiver']));

-- readings
create policy "members can view readings" on public.readings
  for select to authenticated
  using (private.has_role(patient_id, array['owner', 'caregiver', 'patient']));
create policy "patient adds own app readings; owner adds caregiver/import readings" on public.readings
  for insert to authenticated
  with check (
    (private.has_role(patient_id, array['patient']) and source = 'app' and status = 'active')
    or (private.has_role(patient_id, array['owner']) and source in ('caregiver', 'historical_import'))
  );
-- No UPDATE or DELETE policies: changes go through the audited functions below.

-- reading_audit
create policy "caregivers can view the audit trail" on public.reading_audit
  for select to authenticated
  using (private.has_role(patient_id, array['owner', 'caregiver']));

-- schedule & reminder settings
create policy "members can view the schedule" on public.schedule_slots
  for select to authenticated
  using (private.has_role(patient_id, array['owner', 'caregiver', 'patient']));
create policy "owner can add slots" on public.schedule_slots
  for insert to authenticated
  with check (private.has_role(patient_id, array['owner']));
create policy "owner can change slots" on public.schedule_slots
  for update to authenticated
  using (private.has_role(patient_id, array['owner']))
  with check (private.has_role(patient_id, array['owner']));
create policy "owner can remove slots" on public.schedule_slots
  for delete to authenticated
  using (private.has_role(patient_id, array['owner']));

create policy "members can view reminder settings" on public.reminder_settings
  for select to authenticated
  using (private.has_role(patient_id, array['owner', 'caregiver', 'patient']));
create policy "owner can change reminder settings" on public.reminder_settings
  for update to authenticated
  using (private.has_role(patient_id, array['owner']))
  with check (private.has_role(patient_id, array['owner']));

create policy "caregivers can view reminder history" on public.reminder_occurrences
  for select to authenticated
  using (private.has_role(patient_id, array['owner', 'caregiver']));

-- push subscriptions, invitations, flags, device status
create policy "see own or patient's push subscriptions" on public.push_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role(patient_id, array['owner', 'caregiver']));

create policy "owner can view invitations" on public.invitations
  for select to authenticated
  using (private.has_role(patient_id, array['owner']));

create policy "caregivers can view flags" on public.flags
  for select to authenticated
  using (private.has_role(patient_id, array['owner', 'caregiver']));

create policy "see own or patient's device status" on public.device_status
  for select to authenticated
  using (user_id = (select auth.uid()) or private.has_role(patient_id, array['owner', 'caregiver']));

-- ---------------------------------------------------------------------
-- 4. RPC functions: the ONLY ways to change sensitive data.
-- Each one checks permissions itself, then makes a narrow, audited change.
-- The app calls them with supabase.rpc('function_name', {...}).
-- ---------------------------------------------------------------------

-- Grandma: "I made a mistake" — void her own app reading (up to 24 h, to
-- allow for a phone that was offline when she tapped it).
create function public.void_my_reading(p_reading_id uuid, p_reason text default 'Removed by patient')
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.readings%rowtype;
begin
  select * into r from public.readings where id = p_reading_id for update;
  if not found then
    raise exception 'Reading not found' using errcode = 'P0002';
  end if;
  if not private.has_role(r.patient_id, array['patient'])
     or r.created_by is distinct from auth.uid()
     or r.source <> 'app' then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if r.status = 'voided' then
    return; -- already done; doing it twice is harmless ("idempotent")
  end if;
  if r.received_at < now() - interval '24 hours' then
    raise exception 'Too late to remove this reading; ask a caregiver' using errcode = '42501';
  end if;
  perform set_config('app.change_reason', left(coalesce(p_reason, ''), 300), true);
  update public.readings set status = 'voided', void_reason = left(p_reason, 300) where id = p_reading_id;
end;
$$;

-- Owner: correct a reading. `p_expected_version` must match the current
-- version — if someone else changed it meanwhile, we refuse rather than
-- silently overwrite their change.
create function public.correct_reading(
  p_reading_id uuid,
  p_expected_version int,
  p_value numeric,
  p_measurement_type text,
  p_meal_type text,
  p_measured_at timestamptz,
  p_notes text,
  p_reason text
)
returns public.readings
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.readings%rowtype;
begin
  select * into r from public.readings where id = p_reading_id for update;
  if not found then
    raise exception 'Reading not found' using errcode = 'P0002';
  end if;
  if not private.has_role(r.patient_id, array['owner']) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if r.version <> p_expected_version then
    raise exception 'This reading was changed by someone else. Reload and try again.' using errcode = '40001';
  end if;
  if nullif(trim(p_reason), '') is null then
    raise exception 'A reason is required for every correction' using errcode = '22023';
  end if;
  perform set_config('app.change_reason', left(p_reason, 300), true);
  update public.readings
  set value_mmol_l = p_value,
      measurement_type = p_measurement_type,
      meal_type = p_meal_type,
      measured_at = p_measured_at,
      notes = nullif(trim(p_notes), '')
  where id = p_reading_id
  returning * into r;
  return r;
end;
$$;

-- Owner: void (or restore) a reading, with a reason.
create function public.set_reading_status(
  p_reading_id uuid,
  p_expected_version int,
  p_status text,
  p_reason text
)
returns public.readings
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.readings%rowtype;
begin
  select * into r from public.readings where id = p_reading_id for update;
  if not found then
    raise exception 'Reading not found' using errcode = 'P0002';
  end if;
  if not private.has_role(r.patient_id, array['owner']) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if r.version <> p_expected_version then
    raise exception 'This reading was changed by someone else. Reload and try again.' using errcode = '40001';
  end if;
  if p_status not in ('active', 'voided') or nullif(trim(p_reason), '') is null then
    raise exception 'A valid status and a reason are required' using errcode = '22023';
  end if;
  perform set_config('app.change_reason', left(p_reason, 300), true);
  update public.readings
  set status = p_status,
      void_reason = case when p_status = 'voided' then left(p_reason, 300) end
  where id = p_reading_id
  returning * into r;
  return r;
end;
$$;

-- Grandma: change her language (also used for her notifications).
create function public.set_my_language(p_language text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_language not in ('en', 've') then
    raise exception 'Unsupported language' using errcode = '22023';
  end if;
  update public.patients p
  set preferred_language = p_language
  where exists (
    select 1 from public.patient_members m
    where m.patient_id = p.id and m.user_id = auth.uid() and m.role = 'patient'
  )
  and private.has_role(p.id, array['patient']);
end;
$$;

-- Grandma's phone: save its push subscription (one row per browser).
create function public.register_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_patient uuid;
begin
  select m.patient_id into v_patient
  from public.patient_members m
  where m.user_id = auth.uid() and m.role = 'patient'
  limit 1;
  if v_patient is null or not private.has_role(v_patient, array['patient']) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  if p_endpoint !~ '^https://' or char_length(p_endpoint) > 1000 then
    raise exception 'Invalid push endpoint' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (user_id, patient_id, endpoint, p256dh, auth, user_agent, active)
  values (auth.uid(), v_patient, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300), true)
  on conflict (endpoint) do update
    set user_id = excluded.user_id,
        patient_id = excluded.patient_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent,
        active = true,
        last_error = null,
        last_error_at = null;
end;
$$;

-- Grandma's phone: "I'm alive, here's my state" (called on every sync).
create function public.report_device_status(
  p_pending_count int,
  p_synced boolean,
  p_notification_permission text,
  p_push_subscribed boolean,
  p_schedule_fetched boolean,
  p_app_version text,
  p_user_agent text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_patient uuid;
begin
  select m.patient_id into v_patient
  from public.patient_members m
  where m.user_id = auth.uid() and m.role = 'patient'
  limit 1;
  if v_patient is null or not private.has_role(v_patient, array['patient']) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;

  insert into public.device_status as d (
    user_id, patient_id, last_seen_at, last_sync_at, pending_count,
    notification_permission, push_subscribed, schedule_fetched_at, app_version, user_agent
  )
  values (
    auth.uid(), v_patient, now(),
    case when p_synced then now() end,
    greatest(p_pending_count, 0),
    p_notification_permission, p_push_subscribed,
    case when p_schedule_fetched then now() end,
    left(p_app_version, 40), left(p_user_agent, 300)
  )
  on conflict (user_id) do update
    set last_seen_at = now(),
        last_sync_at = case when p_synced then now() else d.last_sync_at end,
        pending_count = greatest(p_pending_count, 0),
        notification_permission = excluded.notification_permission,
        push_subscribed = excluded.push_subscribed,
        schedule_fetched_at = case when p_schedule_fetched then now() else d.schedule_fetched_at end,
        app_version = excluded.app_version,
        user_agent = excluded.user_agent;

  -- The phone is back in touch: close the "not syncing" flag automatically.
  update public.flags
  set acknowledged_at = now(), details = details || '{"auto_resolved": true}'::jsonb
  where patient_id = v_patient and kind = 'phone_not_syncing' and acknowledged_at is null;

  if p_notification_permission = 'granted' and p_push_subscribed then
    update public.flags
    set acknowledged_at = now(), details = details || '{"auto_resolved": true}'::jsonb
    where patient_id = v_patient and kind = 'notifications_off' and acknowledged_at is null;
  end if;
end;
$$;

-- Caregiver/owner: mark a flag as seen.
create function public.acknowledge_flag(p_flag_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_patient uuid;
begin
  select patient_id into v_patient from public.flags where id = p_flag_id;
  if v_patient is null or not private.has_role(v_patient, array['owner', 'caregiver']) then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  update public.flags
  set acknowledged_at = now(), acknowledged_by = auth.uid()
  where id = p_flag_id and acknowledged_at is null;
end;
$$;

grant execute on function
  public.void_my_reading(uuid, text),
  public.correct_reading(uuid, int, numeric, text, text, timestamptz, text, text),
  public.set_reading_status(uuid, int, text, text),
  public.set_my_language(text),
  public.register_push_subscription(text, text, text, text),
  public.report_device_status(int, boolean, text, boolean, boolean, text, text),
  public.acknowledge_flag(uuid)
to authenticated;

-- ---------------------------------------------------------------------
-- 5. One-time setup, run by YOU in the Supabase SQL editor (never by the
-- app): makes your account the owner and creates Grandma's patient record
-- with a starting schedule. Nobody signed in to the app can call this.
-- ---------------------------------------------------------------------
create function public.bootstrap_owner(p_owner_email text, p_patient_first_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner uuid;
  v_patient uuid;
begin
  select id into v_owner from auth.users where lower(email) = lower(p_owner_email);
  if v_owner is null then
    raise exception 'No account with that email. Register on /admin/register first.';
  end if;
  if exists (select 1 from public.patient_members where role = 'owner') then
    raise exception 'An owner already exists. This function only runs once.';
  end if;

  update public.profiles
  set status = 'active', kind = 'caregiver', status_changed_at = now()
  where id = v_owner;

  insert into public.patients (first_name) values (p_patient_first_name) returning id into v_patient;
  insert into public.patient_members (patient_id, user_id, role) values (v_patient, v_owner, 'owner');
  insert into public.reminder_settings (patient_id) values (v_patient);

  -- Illustrative starting schedule from the project brief (editable later).
  insert into public.schedule_slots (patient_id, meal, measurement_type, local_time) values
    (v_patient, 'breakfast', 'before', '07:00'),
    (v_patient, 'breakfast', 'after', '08:00'),
    (v_patient, 'lunch', 'before', '13:00'),
    (v_patient, 'lunch', 'after', '14:00'),
    (v_patient, 'dinner', 'before', '20:00'),
    (v_patient, 'dinner', 'after', '21:00');

  return v_patient;
end;
$$;

revoke execute on function public.bootstrap_owner(text, text) from public, anon, authenticated;
