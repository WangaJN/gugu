// Summary numbers for the caregiver's trends page.
// Descriptive only: averages, counts, ranges. No "good/bad" judgements.

import type { MeasurementType, Reading } from '../types.ts'
import { addDays, getLocalParts } from './time.ts'

export type Summary = { count: number; average: number | null; min: number | null; max: number | null }

const round1 = (n: number) => Math.round(n * 10) / 10

export function summarise(values: number[]): Summary {
  if (values.length === 0) return { count: 0, average: null, min: null, max: null }
  const total = values.reduce((sum, v) => sum + v, 0)
  return { count: values.length, average: round1(total / values.length), min: Math.min(...values), max: Math.max(...values) }
}

const active = (readings: Reading[]) => readings.filter((r) => r.status === 'active')

export function summaryByType(readings: Reading[]): Record<MeasurementType, Summary> {
  const list = active(readings)
  return {
    before: summarise(list.filter((r) => r.measurementType === 'before').map((r) => r.valueMmolL)),
    after: summarise(list.filter((r) => r.measurementType === 'after').map((r) => r.valueMmolL)),
  }
}

export type PeriodAverage = { period: string; before: number | null; after: number | null; count: number }

// Group by a "period key" (day, week or month) and average each type.
function averagesBy(readings: Reading[], keyOf: (dateKey: string) => string, timeZone: string): PeriodAverage[] {
  const groups = new Map<string, Reading[]>()
  for (const reading of active(readings)) {
    const key = keyOf(getLocalParts(new Date(reading.measuredAt), timeZone).dateKey)
    groups.set(key, [...(groups.get(key) ?? []), reading])
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, list]) => {
      const byType = summaryByType(list)
      return { period, before: byType.before.average, after: byType.after.average, count: list.length }
    })
}

export const dailyAverages = (readings: Reading[], timeZone: string) => averagesBy(readings, (d) => d, timeZone)

// Weeks start on Monday; the key is that Monday's date.
export function weekStart(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() // 0 = Sunday
  return addDays(dateKey, -((weekday + 6) % 7))
}
export const weeklyAverages = (readings: Reading[], timeZone: string) => averagesBy(readings, weekStart, timeZone)
export const monthlyAverages = (readings: Reading[], timeZone: string) => averagesBy(readings, (d) => d.slice(0, 7), timeZone)

export type OccurrenceLite = { local_date: string; status: string }
export type DayConsistency = { date: string; scheduled: number; recorded: number; missed: number; percent: number }

// Recording consistency: of the scheduled readings each day, how many were
// recorded? Only days that are finished or have any result are counted.
export function consistencyByDay(occurrences: OccurrenceLite[]): DayConsistency[] {
  const days = new Map<string, DayConsistency>()
  for (const occ of occurrences) {
    const day = days.get(occ.local_date) ?? { date: occ.local_date, scheduled: 0, recorded: 0, missed: 0, percent: 0 }
    day.scheduled++
    if (occ.status === 'satisfied') day.recorded++
    if (occ.status === 'missed') day.missed++
    days.set(occ.local_date, day)
  }
  return [...days.values()]
    .map((day) => ({ ...day, percent: day.scheduled ? Math.round((day.recorded / day.scheduled) * 100) : 0 }))
    .sort((a, b) => a.date.localeCompare(b.date))
}
