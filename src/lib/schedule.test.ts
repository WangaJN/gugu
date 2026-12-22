import { describe, expect, it } from 'vitest'
import type { MeasurementType, Reading, ScheduleSlot } from '../types.ts'
import { findCompletedSlotIds, findNextSlot, slotLabel } from './schedule.ts'
import { getLocalParts } from './time.ts'

const slots: ScheduleSlot[] = [
  { id: 'bb', meal: 'breakfast', measurementType: 'before', localTime: '07:00' },
  { id: 'ba', meal: 'breakfast', measurementType: 'after', localTime: '08:00' },
  { id: 'lb', meal: 'lunch', measurementType: 'before', localTime: '13:00' },
  { id: 'la', meal: 'lunch', measurementType: 'after', localTime: '14:00' },
]

// Helper that builds a test reading with sensible defaults.
function reading(
  measurementType: MeasurementType,
  measuredAt: string,
  status: Reading['status'] = 'active',
): Reading {
  return { id: measuredAt, valueMmolL: 7, unit: 'mmol/L', measurementType, measuredAt, status }
}

const TODAY = '2026-12-21'
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))

describe('findCompletedSlotIds', () => {
  it('ticks off the closest slot of the same type', () => {
    const done = findCompletedSlotIds(slots, [reading('before', '2026-12-21T07:05:00+02:00')], TODAY)
    expect([...done]).toEqual(['bb'])
  })

  it('ignores readings from another day', () => {
    const done = findCompletedSlotIds(slots, [reading('before', '2026-12-20T07:05:00+02:00')], TODAY)
    expect(done.size).toBe(0)
  })

  it('ignores voided (mistaken) readings', () => {
    const done = findCompletedSlotIds(
      slots,
      [reading('before', '2026-12-21T07:05:00+02:00', 'voided')],
      TODAY,
    )
    expect(done.size).toBe(0)
  })

  it('ignores readings outside the 90-minute window', () => {
    const done = findCompletedSlotIds(slots, [reading('after', '2026-12-21T10:31:00+02:00')], TODAY)
    expect(done.size).toBe(0)
  })
})

describe('findNextSlot', () => {
  it('picks the earliest slot that is not done and still open', () => {
    expect(findNextSlot(slots, new Set(), minutes('06:00'))?.id).toBe('bb')
    expect(findNextSlot(slots, new Set(['bb']), minutes('07:30'))?.id).toBe('ba')
    expect(findNextSlot(slots, new Set(), minutes('13:05'))?.id).toBe('lb')
  })

  it('returns nothing once the day is finished', () => {
    expect(findNextSlot(slots, new Set(), minutes('23:00'))).toBeUndefined()
  })
})

describe('slotLabel', () => {
  it('reads naturally', () => {
    expect(slotLabel(slots[3])).toBe('After lunch')
  })
})

describe('getLocalParts (time zone)', () => {
  it('uses Johannesburg time, not the computer’s time zone', () => {
    // 22:30 UTC on the 20th is already 00:30 on the 21st in South Africa.
    expect(getLocalParts(new Date('2026-12-20T22:30:00Z'))).toEqual({
      dateKey: '2026-12-21',
      hour: 0,
      minutesSinceMidnight: 30,
    })
  })
})
