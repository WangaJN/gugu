// PRACTICE DATA ONLY. Lets us build the screens before the real database
// exists (M6–M8). Delete this file once real data is connected.

import type { Reading, ScheduleSlot } from './types.ts'
import { getLocalParts } from './lib/time.ts'

const todayKey = getLocalParts(new Date()).dateKey

// South Africa is UTC+2 all year (no daylight saving), so "+02:00" is safe.
function todayAt(hhmm: string): string {
  return `${todayKey}T${hhmm}:00+02:00`
}

// The illustrative schedule from the project brief — not medical advice.
export const mockSchedule: ScheduleSlot[] = [
  { id: 'breakfast-before', meal: 'breakfast', measurementType: 'before', localTime: '07:00' },
  { id: 'breakfast-after', meal: 'breakfast', measurementType: 'after', localTime: '08:00' },
  { id: 'lunch-before', meal: 'lunch', measurementType: 'before', localTime: '13:00' },
  { id: 'lunch-after', meal: 'lunch', measurementType: 'after', localTime: '14:00' },
  { id: 'dinner-before', meal: 'dinner', measurementType: 'before', localTime: '20:00' },
  { id: 'dinner-after', meal: 'dinner', measurementType: 'after', localTime: '21:00' },
]

// Two pretend readings "this morning".
export const mockReadings: Reading[] = [
  { id: 'r1', valueMmolL: 7.6, unit: 'mmol/L', measurementType: 'before', measuredAt: todayAt('07:05'), status: 'active' },
  { id: 'r2', valueMmolL: 9.3, unit: 'mmol/L', measurementType: 'after', measuredAt: todayAt('08:10'), status: 'active' },
]
