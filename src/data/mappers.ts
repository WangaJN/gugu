// The database speaks snake_case (value_mmol_l); our app speaks camelCase
// (valueMmolL). These small functions translate between the two, in ONE
// place, so the rest of the app never needs to know database column names.

import type { MealType, Patient, Reading, ScheduleSlot } from '../types.ts'

export type ReadingRow = {
  id: string
  patient_id: string
  value_mmol_l: number | string // Postgres "numeric" can arrive as text
  unit: 'mmol/L'
  measurement_type: 'before' | 'after'
  meal_type: MealType | null
  measured_at: string
  received_at: string
  created_by: string
  source: Reading['source']
  notes: string | null
  status: Reading['status']
  void_reason: string | null
  version: number
  updated_at: string
  updated_by: string | null
}

export function readingFromRow(row: ReadingRow): Reading {
  return {
    id: row.id,
    valueMmolL: Number(row.value_mmol_l),
    unit: 'mmol/L',
    measurementType: row.measurement_type,
    measuredAt: row.measured_at,
    status: row.status,
    source: row.source,
    mealType: row.meal_type,
    notes: row.notes,
    version: row.version,
    receivedAt: row.received_at,
    createdBy: row.created_by,
    syncState: 'synced',
  }
}

export type SlotRow = {
  id: string
  patient_id: string
  meal: ScheduleSlot['meal']
  measurement_type: ScheduleSlot['measurementType']
  local_time: string // "HH:MM:SS"
  enabled: boolean
  updated_at: string
}

export function slotFromRow(row: SlotRow): ScheduleSlot {
  return {
    id: row.id,
    meal: row.meal,
    measurementType: row.measurement_type,
    localTime: row.local_time.slice(0, 5),
    enabled: row.enabled,
  }
}

export type PatientRow = {
  id: string
  first_name: string
  preferred_language: Patient['preferredLanguage']
  time_zone: string
  match_window_minutes: number
  typo_guard_min: number | string
  typo_guard_max: number | string
  review_range_low: number | string | null
  review_range_high: number | string | null
  review_range_source: string | null
  updated_at: string
}

const numOrNull = (value: number | string | null) => (value === null ? null : Number(value))

export function patientFromRow(row: PatientRow): Patient {
  return {
    id: row.id,
    firstName: row.first_name,
    preferredLanguage: row.preferred_language,
    timeZone: row.time_zone,
    matchWindowMinutes: row.match_window_minutes,
    typoGuardMin: Number(row.typo_guard_min),
    typoGuardMax: Number(row.typo_guard_max),
    reviewRangeLow: numOrNull(row.review_range_low),
    reviewRangeHigh: numOrNull(row.review_range_high),
    reviewRangeSource: row.review_range_source,
  }
}
