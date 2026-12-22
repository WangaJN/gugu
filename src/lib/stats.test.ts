import { describe, expect, it } from 'vitest'
import { makeReading } from '../test/fixtures.ts'
import { consistencyByDay, dailyAverages, summarise, summaryByType, weekStart } from './stats.ts'

describe('summarise', () => {
  it('handles no data without inventing numbers', () => {
    expect(summarise([])).toEqual({ count: 0, average: null, min: null, max: null })
  })
  it('rounds the average to one decimal', () => {
    expect(summarise([7.6, 9.3, 5.3])).toEqual({ count: 3, average: 7.4, min: 5.3, max: 9.3 })
  })
})

describe('summaryByType', () => {
  it('leaves voided readings out', () => {
    const s = summaryByType([
      makeReading({ measuredAt: '2026-12-21T07:00:00+02:00', valueMmolL: 6 }),
      makeReading({ measuredAt: '2026-12-21T07:05:00+02:00', valueMmolL: 60, status: 'voided' }),
      makeReading({ measuredAt: '2026-12-21T08:00:00+02:00', valueMmolL: 9, measurementType: 'after' }),
    ])
    expect(s.before.average).toBe(6)
    expect(s.after.average).toBe(9)
  })
})

describe('dailyAverages', () => {
  it('averages each type per local day', () => {
    const days = dailyAverages(
      [
        makeReading({ measuredAt: '2026-12-20T07:00:00+02:00', valueMmolL: 6 }),
        makeReading({ measuredAt: '2026-12-20T13:00:00+02:00', valueMmolL: 8 }),
        makeReading({ measuredAt: '2026-12-21T08:00:00+02:00', valueMmolL: 10, measurementType: 'after' }),
      ],
      'Africa/Johannesburg',
    )
    expect(days).toEqual([
      { period: '2026-12-20', before: 7, after: null, count: 2 },
      { period: '2026-12-21', before: null, after: 10, count: 1 },
    ])
  })
})

describe('weekStart', () => {
  it('returns the Monday of the week', () => {
    expect(weekStart('2026-12-21')).toBe('2026-12-21') // a Monday
    expect(weekStart('2026-12-27')).toBe('2026-12-21') // Sunday
  })
})

describe('consistencyByDay', () => {
  it('counts recorded and missed scheduled readings', () => {
    expect(
      consistencyByDay([
        { local_date: '2026-12-21', status: 'satisfied' },
        { local_date: '2026-12-21', status: 'missed' },
        { local_date: '2026-12-21', status: 'satisfied' },
        { local_date: '2026-12-21', status: 'satisfied' },
      ]),
    ).toEqual([{ date: '2026-12-21', scheduled: 4, recorded: 3, missed: 1, percent: 75 }])
  })
})
