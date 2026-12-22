import { describe, expect, it } from 'vitest'
import { DEFAULT_SLOTS as slots, makeReading, makeSlot } from '../test/fixtures.ts'
import { findCompletedSlotIds, findNextSlot, matchReadingsToSlots, mealForReading, slotKey, sortSlots } from './schedule.ts'
import { getLocalParts } from './time.ts'

const TODAY = '2026-12-21'
const minutes = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))
const at = (hhmm: string, day = TODAY) => `${day}T${hhmm}:00+02:00`

describe('findCompletedSlotIds', () => {
  it('ticks off the closest slot of the same type', () => {
    const done = findCompletedSlotIds(slots, [makeReading({ measuredAt: at('07:05') })], TODAY)
    expect([...done]).toEqual(['bb'])
  })

  it('ignores readings from another day', () => {
    const done = findCompletedSlotIds(slots, [makeReading({ measuredAt: at('07:05', '2026-12-20') })], TODAY)
    expect(done.size).toBe(0)
  })

  it('ignores voided (mistaken) readings', () => {
    const done = findCompletedSlotIds(slots, [makeReading({ measuredAt: at('07:05'), status: 'voided' })], TODAY)
    expect(done.size).toBe(0)
  })

  it('ignores readings outside the window', () => {
    const late = makeReading({ measurementType: 'after', measuredAt: at('10:31') })
    expect(findCompletedSlotIds(slots, [late], TODAY).size).toBe(0)
  })

  it('respects a custom window from the caregiver', () => {
    const reading = makeReading({ measuredAt: at('07:40') })
    expect(findCompletedSlotIds(slots, [reading], TODAY, 30).size).toBe(0)
    expect([...findCompletedSlotIds(slots, [reading], TODAY, 60)]).toEqual(['bb'])
  })

  it('ignores switched-off slots', () => {
    const offBreakfast = slots.map((s) => (s.id === 'bb' ? { ...s, enabled: false } : s))
    expect(findCompletedSlotIds(offBreakfast, [makeReading({ measuredAt: at('07:05') })], TODAY).size).toBe(0)
  })
})

describe('matchReadingsToSlots', () => {
  it('never lets one slot take two readings', () => {
    const first = makeReading({ id: 'one', measuredAt: at('07:00') })
    const second = makeReading({ id: 'two', measuredAt: at('07:20') })
    const matched = matchReadingsToSlots(slots, [first, second], TODAY)
    expect(matched.size).toBe(1)
    expect(matched.get('bb')?.id).toBe('one')
  })
})

describe('findNextSlot', () => {
  it('picks the earliest slot that is not done and still open', () => {
    expect(findNextSlot(slots, new Set(), minutes('06:00'))?.id).toBe('bb')
    expect(findNextSlot(slots, new Set(['bb']), minutes('07:30'))?.id).toBe('ba')
    expect(findNextSlot(slots, new Set(['bb', 'ba']), minutes('13:05'))?.id).toBe('lb')
  })

  it('returns nothing once the day is finished', () => {
    expect(findNextSlot(slots, new Set(), minutes('23:00'))).toBeUndefined()
  })
})

describe('mealForReading', () => {
  it('prefers the meal that was recorded', () => {
    const r = makeReading({ measuredAt: at('07:00'), mealType: 'other' })
    expect(mealForReading(r, slots)).toEqual({ meal: 'other', inferred: false })
  })

  it('otherwise infers it from the schedule, and says so', () => {
    expect(mealForReading(makeReading({ measuredAt: at('13:20') }), slots)).toEqual({ meal: 'lunch', inferred: true })
  })
})

describe('sortSlots and slotKey', () => {
  it('sorts by time and builds translation keys', () => {
    const shuffled = [makeSlot('x', 'dinner', 'before', '20:00'), makeSlot('y', 'breakfast', 'after', '08:00')]
    expect(sortSlots(shuffled).map((s) => s.id)).toEqual(['y', 'x'])
    expect(slotKey(slots[3])).toBe('slots.after.lunch')
  })
})

describe('getLocalParts (time zone)', () => {
  it('uses Johannesburg time, not the computer’s time zone', () => {
    // 22:30 UTC on the 20th is already 00:30 on the 21st in South Africa.
    expect(getLocalParts(new Date('2026-12-20T22:30:00Z'))).toMatchObject({
      dateKey: '2026-12-21',
      hour: 0,
      minutesSinceMidnight: 30,
      timeText: '00:30',
    })
  })
})
