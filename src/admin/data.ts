// Every database request the dashboard makes, in one place.
// Each function throws a readable error if Supabase refuses — the calling
// page shows it. All requests run as the signed-in user, so the database's
// Row Level Security decides what comes back.

import { callFunction, supabase } from '../lib/supabase.ts'
import { patientFromRow, readingFromRow, slotFromRow } from '../data/mappers.ts'
import type { PatientRow, ReadingRow, SlotRow } from '../data/mappers.ts'
import type { MealType, MeasurementType, Reading, ReadingStatus } from '../types.ts'
import { createId } from '../lib/id.ts'

function check<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}

// ---------- patient & schedule ----------
export async function fetchPatient(patientId: string) {
  return patientFromRow(check(await supabase.from('patients').select('*').eq('id', patientId).single()) as PatientRow)
}

export type PatientUpdate = Partial<{
  first_name: string
  preferred_language: 'en' | 've'
  match_window_minutes: number
  typo_guard_min: number
  typo_guard_max: number
  review_range_low: number | null
  review_range_high: number | null
  review_range_source: string | null
}>

export async function updatePatient(patientId: string, changes: PatientUpdate) {
  check(await supabase.from('patients').update(changes).eq('id', patientId).select('id').single())
}

export async function fetchSlots(patientId: string) {
  const rows = check(await supabase.from('schedule_slots').select('*').eq('patient_id', patientId)) as SlotRow[]
  return { slots: rows.map(slotFromRow), lastChanged: rows.map((r) => r.updated_at).sort().at(-1) ?? null }
}

export async function updateSlot(slotId: string, changes: { local_time?: string; enabled?: boolean }) {
  check(await supabase.from('schedule_slots').update(changes).eq('id', slotId).select('id').single())
}

export type ReminderSettings = {
  reminders_enabled: boolean
  snooze_minutes: number
  repeat_after_minutes: number
  max_repeats: number
  quiet_start: string | null
  quiet_end: string | null
  updated_at: string
}

export async function fetchSettings(patientId: string) {
  return check(await supabase.from('reminder_settings').select('*').eq('patient_id', patientId).single()) as ReminderSettings
}

export async function updateSettings(patientId: string, changes: Partial<Omit<ReminderSettings, 'updated_at'>>) {
  check(await supabase.from('reminder_settings').update(changes).eq('patient_id', patientId).select('patient_id').single())
}

// ---------- readings ----------
export async function fetchReadings(patientId: string, fromIso?: string, toIso?: string): Promise<Reading[]> {
  let query = supabase.from('readings').select('*').eq('patient_id', patientId)
  if (fromIso) query = query.gte('measured_at', fromIso)
  if (toIso) query = query.lt('measured_at', toIso)
  const rows = check(await query.order('measured_at', { ascending: false }).limit(5000)) as ReadingRow[]
  return rows.map(readingFromRow)
}

export async function fetchLatestReading(patientId: string): Promise<Reading | null> {
  const rows = check(
    await supabase.from('readings').select('*').eq('patient_id', patientId).eq('status', 'active').order('measured_at', { ascending: false }).limit(1),
  ) as ReadingRow[]
  return rows[0] ? readingFromRow(rows[0]) : null
}

export async function fetchReading(readingId: string) {
  const row = check(await supabase.from('readings').select('*').eq('id', readingId).single()) as ReadingRow
  return { reading: readingFromRow(row), voidReason: row.void_reason, updatedAt: row.updated_at, updatedBy: row.updated_by }
}

export type NewCaregiverReading = {
  patientId: string
  valueMmolL: number
  measurementType: MeasurementType
  mealType: MealType | null
  measuredAt: string
  notes: string | null
  source: 'caregiver' | 'historical_import'
}

export async function addReadings(readings: NewCaregiverReading[]) {
  if (readings.length === 0) return
  check(
    await supabase.from('readings').insert(
      readings.map((r) => ({
        id: createId(),
        patient_id: r.patientId,
        value_mmol_l: r.valueMmolL,
        measurement_type: r.measurementType,
        meal_type: r.mealType,
        measured_at: r.measuredAt,
        notes: r.notes,
        source: r.source,
      })),
    ),
  )
}

export async function correctReading(args: {
  readingId: string
  expectedVersion: number
  valueMmolL: number
  measurementType: MeasurementType
  mealType: MealType | null
  measuredAt: string
  notes: string | null
  reason: string
}) {
  check(
    await supabase.rpc('correct_reading', {
      p_reading_id: args.readingId,
      p_expected_version: args.expectedVersion,
      p_value: args.valueMmolL,
      p_measurement_type: args.measurementType,
      p_meal_type: args.mealType,
      p_measured_at: args.measuredAt,
      p_notes: args.notes,
      p_reason: args.reason,
    }),
  )
}

export async function setReadingStatus(readingId: string, expectedVersion: number, status: ReadingStatus, reason: string) {
  check(
    await supabase.rpc('set_reading_status', {
      p_reading_id: readingId,
      p_expected_version: expectedVersion,
      p_status: status,
      p_reason: reason,
    }),
  )
}

// ---------- audit, flags, device, reminders ----------
export type AuditEntry = {
  id: number
  reading_id: string
  action: 'insert' | 'update'
  old_row: Record<string, unknown> | null
  new_row: Record<string, unknown>
  changed_by: string | null
  changed_at: string
  reason: string | null
}

export async function fetchAuditForReading(readingId: string) {
  return check(
    await supabase.from('reading_audit').select('*').eq('reading_id', readingId).order('changed_at', { ascending: true }),
  ) as AuditEntry[]
}

export async function fetchRecentAudit(patientId: string, limit = 10) {
  return check(
    await supabase.from('reading_audit').select('*').eq('patient_id', patientId).order('changed_at', { ascending: false }).limit(limit),
  ) as AuditEntry[]
}

export type Flag = {
  id: string
  kind: 'missed_reading' | 'outside_review_range' | 'phone_not_syncing' | 'notifications_off'
  details: Record<string, string | boolean>
  reading_id: string | null
  created_at: string
  acknowledged_at: string | null
  acknowledged_by: string | null
}

export async function fetchFlags(patientId: string, openOnly: boolean) {
  let query = supabase.from('flags').select('*').eq('patient_id', patientId)
  if (openOnly) query = query.is('acknowledged_at', null)
  return check(await query.order('created_at', { ascending: false }).limit(200)) as Flag[]
}

export async function acknowledgeFlag(flagId: string) {
  check(await supabase.rpc('acknowledge_flag', { p_flag_id: flagId }))
}

export type DeviceStatus = {
  user_id: string
  last_seen_at: string
  last_sync_at: string | null
  pending_count: number
  notification_permission: string | null
  push_subscribed: boolean
  schedule_fetched_at: string | null
  app_version: string | null
  user_agent: string | null
}

export async function fetchDeviceStatus(patientId: string) {
  return check(await supabase.from('device_status').select('*').eq('patient_id', patientId)) as DeviceStatus[]
}

export async function fetchOccurrences(patientId: string, fromDate: string) {
  return check(
    await supabase
      .from('reminder_occurrences')
      .select('id, slot_id, local_date, scheduled_for, status, send_count, last_sent_at')
      .eq('patient_id', patientId)
      .gte('local_date', fromDate)
      .order('scheduled_for', { ascending: true }),
  ) as { id: string; slot_id: string; local_date: string; scheduled_for: string; status: string; send_count: number; last_sent_at: string | null }[]
}

// ---------- people ----------
export type Person = {
  id: string
  email: string
  display_name: string
  kind: 'caregiver' | 'patient'
  status: 'pending' | 'active' | 'disabled'
  created_at: string
  role: string | null
}

export async function fetchPeople(patientId: string): Promise<Person[]> {
  const profiles = check(await supabase.from('profiles').select('id, email, display_name, kind, status, created_at')) as Omit<Person, 'role'>[]
  const members = check(await supabase.from('patient_members').select('user_id, role').eq('patient_id', patientId)) as { user_id: string; role: string }[]
  const roleOf = new Map(members.map((m) => [m.user_id, m.role]))
  return profiles
    .map((p) => ({ ...p, role: roleOf.get(p.id) ?? null }))
    .filter((p) => p.role !== null || p.status === 'pending')
}

export async function fetchNames(): Promise<Map<string, string>> {
  const rows = check(await supabase.from('profiles').select('id, display_name, email')) as { id: string; display_name: string; email: string }[]
  return new Map(rows.map((r) => [r.id, r.display_name || r.email]))
}

// ---------- server functions ----------
export const manageAccess = (action: 'approve' | 'revoke' | 'restore', userId: string) =>
  callFunction<{ ok: true }>('manage-access', { action, userId })

export const createPhoneInvite = (patientEmail?: string) =>
  callFunction<{ token: string; expiresAt: string }>('create-phone-invite', patientEmail ? { patientEmail } : {})

export const sendManualReminder = () => callFunction<{ ok: true; sent: number }>('send-manual-reminder')
