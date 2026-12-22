// Small builders for test data. Each test states only what matters to it;
// everything else gets a sensible default. (DRY for tests.)
import type { MeasurementType, Reading, ScheduleSlot } from '../types.ts'

export function makeReading(overrides: Partial<Reading> & { measuredAt: string }): Reading {
  return {
    id: overrides.measuredAt,
    valueMmolL: 7,
    unit: 'mmol/L',
    measurementType: 'before',
    status: 'active',
    source: 'app',
    mealType: null,
    notes: null,
    version: 1,
    receivedAt: overrides.measuredAt,
    createdBy: null,
    syncState: 'synced',
    ...overrides,
  }
}

export function makeSlot(id: string, meal: ScheduleSlot['meal'], measurementType: MeasurementType, localTime: string, enabled = true): ScheduleSlot {
  return { id, meal, measurementType, localTime, enabled }
}

// Grandma's default day (the same times the database creates).
export const DEFAULT_SLOTS: ScheduleSlot[] = [
  makeSlot('bb', 'breakfast', 'before', '07:00'),
  makeSlot('ba', 'breakfast', 'after', '08:00'),
  makeSlot('lb', 'lunch', 'before', '13:00'),
  makeSlot('la', 'lunch', 'after', '14:00'),
  makeSlot('db', 'dinner', 'before', '20:00'),
  makeSlot('da', 'dinner', 'after', '21:00'),
]
