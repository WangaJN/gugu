// Group readings by day for the history list: newest day first, and within
// a day, earliest reading first (like her paper log).

import type { Reading } from '../types.ts'
import { addDays, getLocalParts } from './time.ts'
import type { LocalParts } from './time.ts'

export type DayGroup = {
  dateKey: string
  kind: 'today' | 'yesterday' | 'other'
  parts: LocalParts // for writing the date out
  readings: Reading[]
}

export function groupReadingsByDay(readings: Reading[], now: Date, timeZone: string): DayGroup[] {
  const todayKey = getLocalParts(now, timeZone).dateKey
  const yesterdayKey = addDays(todayKey, -1)
  const groups = new Map<string, DayGroup>()

  const sorted = [...readings].sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt))
  for (const reading of sorted) {
    const parts = getLocalParts(new Date(reading.measuredAt), timeZone)
    let group = groups.get(parts.dateKey)
    if (!group) {
      group = {
        dateKey: parts.dateKey,
        kind: parts.dateKey === todayKey ? 'today' : parts.dateKey === yesterdayKey ? 'yesterday' : 'other',
        parts,
        readings: [],
      }
      groups.set(parts.dateKey, group)
    }
    group.readings.push(reading)
  }

  return [...groups.values()].sort((a, b) => b.dateKey.localeCompare(a.dateKey))
}
