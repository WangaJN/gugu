// Schedule logic: which planned readings are done, and what comes next.
// Plain functions with no React in them: easy to understand and to test.
// (The server has a copy of the matching rule in
// supabase/functions/_shared/schedule.ts — keep the two in step.)

import type { Meal, Reading, ScheduleSlot } from '../types.ts'
import { DEFAULT_TIME_ZONE, getLocalParts, timeToMinutes } from './time.ts'

// The 2013 paper log shows meal times drifting by up to two hours, so the
// default is generous. Caregivers can change it (patients.match_window_minutes).
export const DEFAULT_MATCH_WINDOW_MINUTES = 90

// Return slots in time order (earliest first) without changing the original.
export function sortSlots(slots: ScheduleSlot[]): ScheduleSlot[] {
  return [...slots].sort((a, b) => timeToMinutes(a.localTime) - timeToMinutes(b.localTime))
}

// Find the slot a reading belongs to: the CLOSEST enabled slot of the same
// type (before/after) within the window, judged by clock time of day.
export function closestSlot(
  reading: Pick<Reading, 'measurementType' | 'measuredAt'>,
  slots: ScheduleSlot[],
  windowMinutes = DEFAULT_MATCH_WINDOW_MINUTES,
  timeZone = DEFAULT_TIME_ZONE,
): ScheduleSlot | undefined {
  const minutes = getLocalParts(new Date(reading.measuredAt), timeZone).minutesSinceMidnight
  let best: ScheduleSlot | undefined
  let bestDistance = Infinity
  for (const slot of slots) {
    if (!slot.enabled || slot.measurementType !== reading.measurementType) continue
    const distance = Math.abs(timeToMinutes(slot.localTime) - minutes)
    if (distance <= windowMinutes && distance < bestDistance) {
      best = slot
      bestDistance = distance
    }
  }
  return best
}

// For one day: which slot got which reading? (slotId -> reading)
// Voided readings never count, and one reading never ticks off two slots.
export function matchReadingsToSlots(
  slots: ScheduleSlot[],
  readings: Reading[],
  dateKey: string,
  windowMinutes = DEFAULT_MATCH_WINDOW_MINUTES,
  timeZone = DEFAULT_TIME_ZONE,
): Map<string, Reading> {
  const matched = new Map<string, Reading>()
  for (const reading of readings) {
    if (reading.status === 'voided') continue
    if (getLocalParts(new Date(reading.measuredAt), timeZone).dateKey !== dateKey) continue
    const slot = closestSlot(reading, slots, windowMinutes, timeZone)
    if (slot && !matched.has(slot.id)) matched.set(slot.id, reading)
  }
  return matched
}

// The ids of today's slots that already have a reading.
export function findCompletedSlotIds(
  slots: ScheduleSlot[],
  readings: Reading[],
  dateKey: string,
  windowMinutes = DEFAULT_MATCH_WINDOW_MINUTES,
  timeZone = DEFAULT_TIME_ZONE,
): Set<string> {
  return new Set(matchReadingsToSlots(slots, readings, dateKey, windowMinutes, timeZone).keys())
}

// The next slot Grandma should do: the earliest one that isn't done and
// whose window hasn't closed yet. Returns undefined when the day is finished.
export function findNextSlot(
  slots: ScheduleSlot[],
  completedIds: Set<string>,
  nowMinutes: number,
  windowMinutes = DEFAULT_MATCH_WINDOW_MINUTES,
): ScheduleSlot | undefined {
  return sortSlots(slots).find(
    (slot) =>
      slot.enabled &&
      !completedIds.has(slot.id) &&
      timeToMinutes(slot.localTime) + windowMinutes >= nowMinutes,
  )
}

// Which meal was this reading probably for? The recorded meal wins; if
// none was recorded, we INFER it from the schedule (and say so in the UI).
export function mealForReading(
  reading: Reading,
  slots: ScheduleSlot[],
  windowMinutes = DEFAULT_MATCH_WINDOW_MINUTES,
  timeZone = DEFAULT_TIME_ZONE,
): { meal: Meal | 'other' | null; inferred: boolean } {
  if (reading.mealType) return { meal: reading.mealType, inferred: false }
  const slot = closestSlot(reading, slots, windowMinutes, timeZone)
  return { meal: slot?.meal ?? null, inferred: slot !== undefined }
}

// Translation key for a slot, e.g. "slots.after.lunch".
export function slotKey(slot: Pick<ScheduleSlot, 'measurementType' | 'meal'>): string {
  return `slots.${slot.measurementType}.${slot.meal}`
}
