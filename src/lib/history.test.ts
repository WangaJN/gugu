import { describe, expect, it } from 'vitest'
import { makeReading } from '../test/fixtures.ts'
import { groupReadingsByDay } from './history.ts'

const TZ = 'Africa/Johannesburg'
const NOW = new Date('2026-12-21T10:00:00+02:00')

describe('groupReadingsByDay', () => {
  it('groups by local day, newest day first, readings in time order', () => {
    const groups = groupReadingsByDay(
      [
        makeReading({ id: 'b', measuredAt: '2026-12-21T08:00:00+02:00' }),
        makeReading({ id: 'old', measuredAt: '2026-12-18T07:00:00+02:00' }),
        makeReading({ id: 'a', measuredAt: '2026-12-21T07:00:00+02:00' }),
        makeReading({ id: 'y', measuredAt: '2026-12-20T13:00:00+02:00' }),
      ],
      NOW,
      TZ,
    )
    expect(groups.map((g) => [g.dateKey, g.kind])).toEqual([
      ['2026-12-21', 'today'],
      ['2026-12-20', 'yesterday'],
      ['2026-12-18', 'other'],
    ])
    expect(groups[0].readings.map((r) => r.id)).toEqual(['a', 'b'])
  })

  it('puts a reading at 00:30 local time on the right day', () => {
    const [group] = groupReadingsByDay([makeReading({ measuredAt: '2026-12-20T22:30:00Z' })], NOW, TZ)
    expect(group.dateKey).toBe('2026-12-21')
  })

  it('sorts by real time even when timestamps are written differently', () => {
    const groups = groupReadingsByDay(
      [
        makeReading({ id: 'later', measuredAt: '2026-12-21T06:30:00+00:00' }), // 08:30 local
        makeReading({ id: 'earlier', measuredAt: '2026-12-21T07:15:00+02:00' }), // 07:15 local
      ],
      NOW,
      TZ,
    )
    expect(groups[0].readings.map((r) => r.id)).toEqual(['earlier', 'later'])
  })
})
