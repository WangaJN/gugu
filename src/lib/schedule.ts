// Schedule logic: which planned readings are done, and what comes next.
// These are plain functions with no React in them. That keeps them easy to
// understand and easy to test (we'll add tests in M3).

import type { Reading, ScheduleSlot } from '../types.ts'
import { getLocalParts, timeToMinutes } from './time.ts'

// A reading counts towards a slot if it was taken within this many minutes
// of the slot's time. The 2013 paper log shows meal times drifting by up to
// two hours, so we are generous. This becomes a caregiver setting later.
export const MATCH_WINDOW_MINUTES = 90

// Return slots in time order (earliest first) without changing the original.
export function sortSlots(slots: ScheduleSlot[]): ScheduleSlot[] {
  return [...slots].sort((a, b) => timeToMinutes(a.localTime) - timeToMinutes(b.localTime))
}

// Work out which of today's slots already have a reading.
// Each reading is matched to the CLOSEST slot of the same type (before/after)
// within the window, so one reading can never tick off two slots.
export function findCompletedSlotIds(
  slots: ScheduleSlot[],
  readings: Reading[],
  todayKey: string,
): Set<string> {
  const completed = new Set<string>()

  for (const reading of readings) {
    if (reading.status === 'voided') continue // a removed mistake doesn't count
    const local = getLocalParts(new Date(reading.measuredAt))
    if (local.dateKey !== todayKey) continue // not today: skip it

    let bestSlot: ScheduleSlot | undefined
    let bestDistance = Infinity

    for (const slot of slots) {
      if (slot.measurementType !== reading.measurementType) continue
      const distance = Math.abs(timeToMinutes(slot.localTime) - local.minutesSinceMidnight)
      if (distance <= MATCH_WINDOW_MINUTES && distance < bestDistance) {
        bestSlot = slot
        bestDistance = distance
      }
    }

    if (bestSlot) completed.add(bestSlot.id)
  }

  return completed
}

// The next slot Grandma should do: the earliest one that isn't done and
// whose window hasn't closed yet. Returns undefined when the day is finished.
export function findNextSlot(
  slots: ScheduleSlot[],
  completedIds: Set<string>,
  nowMinutes: number,
): ScheduleSlot | undefined {
  return sortSlots(slots).find(
    (slot) =>
      !completedIds.has(slot.id) &&
      timeToMinutes(slot.localTime) + MATCH_WINDOW_MINUTES >= nowMinutes,
  )
}

// "Before breakfast", "After dinner", ... (English for now; translated in M5)
export function slotLabel(slot: ScheduleSlot): string {
  const when = slot.measurementType === 'before' ? 'Before' : 'After'
  return `${when} ${slot.meal}`
}
