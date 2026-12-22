-- SECURITY TESTS for the database rules (Row Level Security + functions).
-- Run with:  npm run db:test
--
-- How it works: everything runs inside a transaction that is ROLLED BACK
-- at the end, so the test data never stays in the database. For each check
-- we "become" a user by setting the same values Supabase sets for a real
-- signed-in request (the role, and the user id inside the JWT claims).

begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(37);

-- ---------- test people (created as the database superuser) ----------
insert into auth.users (id, email, raw_app_meta_data, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'owner@test.local',     '{}',                  '{"display_name":"Owner"}'),
  ('22222222-2222-2222-2222-222222222222', 'gogo@test.local',      '{"kind":"patient"}',  '{}'),
  ('33333333-3333-3333-3333-333333333333', 'carer@test.local',     '{}',                  '{"display_name":"Carer"}'),
  ('44444444-4444-4444-4444-444444444444', 'pending@test.local',   '{}',                  '{"display_name":"Pending"}'),
  ('55555555-5555-5555-5555-555555555555', 'stranger@test.local',  '{}',                  '{"display_name":"Stranger"}'),
  -- Someone who signs up and tries to claim to be a patient via user metadata:
  ('66666666-6666-6666-6666-666666666666', 'sneaky@test.local',    '{}',                  '{"kind":"patient"}');

select is(
  (select status from profiles where id = '33333333-3333-3333-3333-333333333333'),
  'pending',
  'new caregiver sign-ups start as pending'
);
select is(
  (select kind || '/' || status from profiles where id = '66666666-6666-6666-6666-666666666666'),
  'caregiver/pending',
  'user-editable metadata cannot make someone a patient'
);

-- Patient A (Gogo) with an owner, an approved caregiver and Gogo's phone.
create temporary table ids as
  select public.bootstrap_owner('owner@test.local', 'Gogo') as patient_a;
grant select on ids to authenticated, anon;

update profiles set status = 'active' where id = '33333333-3333-3333-3333-333333333333';
insert into patient_members (patient_id, user_id, role)
  select patient_a, '33333333-3333-3333-3333-333333333333'::uuid, 'caregiver' from ids
  union all
  select patient_a, '22222222-2222-2222-2222-222222222222'::uuid, 'patient' from ids;

-- Patient B: a different family. The stranger is its owner.
insert into patients (id, first_name) values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Other');
update profiles set status = 'active' where id = '55555555-5555-5555-5555-555555555555';
insert into patient_members (patient_id, user_id, role)
  values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '55555555-5555-5555-5555-555555555555', 'owner');

-- One reading each, plus a flag for patient A.
insert into readings (id, patient_id, value_mmol_l, measurement_type, measured_at, source, created_by)
  select 'a0000000-0000-0000-0000-000000000001', patient_a, 7.6, 'before', now() - interval '1 hour', 'caregiver',
         '11111111-1111-1111-1111-111111111111' from ids;
insert into readings (id, patient_id, value_mmol_l, measurement_type, measured_at, source, created_by)
  values ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 5.0, 'before', now(), 'caregiver',
          '55555555-5555-5555-5555-555555555555');
insert into flags (patient_id, kind) select patient_a, 'phone_not_syncing' from ids;

-- Helper: become a signed-in user for the next statements.
create function pg_temp.act_as(user_id uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.act_as_superuser() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- Run an UPDATE and say how many rows it really changed.
create function pg_temp.rows_changed(sql text) returns int language plpgsql as $$
declare n int;
begin
  execute sql;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- =====================================================================
-- GRANDMA'S PHONE
-- =====================================================================
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');

select is((select count(*)::int from patients), 1, 'Gogo sees only her own patient record');

select lives_ok(
  $$ insert into readings (id, patient_id, value_mmol_l, measurement_type, measured_at, source, created_by)
     select 'a0000000-0000-0000-0000-000000000002', patient_a, 9.3, 'after', now(), 'app',
            '11111111-1111-1111-1111-111111111111' from ids $$,
  'Gogo can add her own app reading'
);
select is(
  (select created_by::text from readings where id = 'a0000000-0000-0000-0000-000000000002'),
  '22222222-2222-2222-2222-222222222222',
  'the server records who really created it (a faked created_by is ignored)'
);
select throws_ok(
  $$ insert into readings (patient_id, value_mmol_l, measurement_type, measured_at, source)
     select patient_a, 5, 'before', now(), 'caregiver' from ids $$,
  '42501', null, 'Gogo cannot pretend a reading came from a caregiver'
);
select throws_ok(
  $$ insert into readings (patient_id, value_mmol_l, measurement_type, measured_at, source)
     values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 5, 'before', now(), 'app') $$,
  '42501', null, 'Gogo cannot add readings to another patient'
);
select throws_ok(
  $$ update readings set value_mmol_l = 1 $$,
  '42501', null, 'Gogo cannot edit readings directly'
);
select throws_ok(
  $$ delete from readings $$,
  '42501', null, 'Gogo cannot delete readings'
);
select is((select count(*)::int from flags), 0, 'Gogo does not see caregiver flags');
select is((select count(*)::int from reading_audit), 0, 'Gogo does not see the audit trail');
select is((select count(*)::int from invitations), 0, 'Gogo does not see invitations');
select lives_ok(
  $$ select void_my_reading('a0000000-0000-0000-0000-000000000002', 'Typed it wrong') $$,
  'Gogo can remove her own fresh mistake'
);
select is(
  (select status from readings where id = 'a0000000-0000-0000-0000-000000000002'),
  'voided',
  '…which marks it voided rather than deleting it'
);
select throws_ok(
  $$ select void_my_reading('a0000000-0000-0000-0000-000000000001', 'not mine') $$,
  '42501', null, 'Gogo cannot remove a reading a caregiver added'
);
select throws_ok(
  $$ select bootstrap_owner('gogo@test.local', 'X') $$,
  '42501', null, 'nobody signed in can run the one-time owner set-up'
);

-- =====================================================================
-- APPROVED CAREGIVER
-- =====================================================================
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');

select is((select count(*)::int from readings), 2, 'caregiver sees all of Gogo''s readings (and only hers)');
select is(
  (select count(*)::int from readings where patient_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  0, 'caregiver cannot see the other family''s readings'
);
select is((select count(*)::int from flags), 1, 'caregiver sees flags');
select is((select count(*)::int from reading_audit) > 0, true, 'caregiver sees the audit trail');
select throws_ok(
  $$ insert into readings (patient_id, value_mmol_l, measurement_type, measured_at, source)
     select patient_a, 5, 'before', now(), 'caregiver' from ids $$,
  '42501', null, 'caregiver (not owner) cannot add readings'
);
select throws_ok(
  $$ select correct_reading('a0000000-0000-0000-0000-000000000001', 1, 6.0, 'before', null, now(), null, 'x') $$,
  '42501', null, 'caregiver (not owner) cannot correct readings'
);
select is(
  pg_temp.rows_changed($$ update patients set first_name = 'Hacked' $$),
  0, 'caregiver cannot change patient settings'
);
select is((select count(*)::int from invitations), 0, 'caregiver cannot see invitations');

-- =====================================================================
-- PENDING (NOT YET APPROVED) AND OTHER FAMILY
-- =====================================================================
select pg_temp.act_as('44444444-4444-4444-4444-444444444444');
select is((select count(*)::int from readings), 0, 'pending account sees no readings');
select is((select count(*)::int from patients), 0, 'pending account sees no patients');

select pg_temp.act_as('55555555-5555-5555-5555-555555555555');
select is((select count(*)::int from readings), 1, 'other family''s owner sees only their own reading');
select throws_ok(
  $$ select correct_reading('a0000000-0000-0000-0000-000000000001', 1, 6.0, 'before', null, now(), null, 'x') $$,
  '42501', null, 'another family''s owner cannot correct Gogo''s readings'
);

-- =====================================================================
-- OWNER: corrections are checked and audited
-- =====================================================================
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');

select throws_ok(
  $$ select correct_reading('a0000000-0000-0000-0000-000000000001', 99, 6.0, 'before', null, now(), null, 'typo') $$,
  '40001', null, 'a stale version is rejected (someone else changed it first)'
);
select throws_ok(
  $$ select correct_reading('a0000000-0000-0000-0000-000000000001', 1, 6.0, 'before', null, now(), null, '  ') $$,
  '22023', null, 'a correction must have a reason'
);
select is(
  (select version from correct_reading('a0000000-0000-0000-0000-000000000001', 1, 6.7, 'before', null,
     (select measured_at from readings where id = 'a0000000-0000-0000-0000-000000000001'), null, 'Misread the meter')),
  2, 'owner can correct a reading; version goes up'
);
select is(
  (select (old_row ->> 'value_mmol_l') || ' -> ' || (new_row ->> 'value_mmol_l') || ' by ' || changed_by::text || ': ' || reason
   from reading_audit where reading_id = 'a0000000-0000-0000-0000-000000000001' and action = 'update'),
  '7.6 -> 6.7 by 11111111-1111-1111-1111-111111111111: Misread the meter',
  'the audit trail keeps the old value, new value, who, and why'
);
select throws_ok(
  $$ delete from readings $$,
  '42501', null, 'even the owner cannot delete readings'
);
select is(
  pg_temp.rows_changed($$ update patients set match_window_minutes = 60 $$),
  1, 'owner can change patient settings'
);

-- =====================================================================
-- NOT SIGNED IN, REVOCATION, AND THE LAST LINE OF DEFENCE
-- =====================================================================
select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
select throws_ok($$ select * from readings $$, '42501', null, 'not signed in: no access to readings at all');

select pg_temp.act_as_superuser();
update profiles set status = 'disabled' where id = '33333333-3333-3333-3333-333333333333';
select pg_temp.act_as('33333333-3333-3333-3333-333333333333');
select is((select count(*)::int from readings), 0, 'a revoked caregiver immediately sees nothing');

select pg_temp.act_as_superuser();
select throws_like(
  $$ delete from readings $$,
  '%never deleted%', 'even the database superuser cannot delete readings (trigger)'
);

select * from finish();
rollback;
