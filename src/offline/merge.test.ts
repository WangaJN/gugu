import { describe, expect, it } from 'vitest'
import { makeReading } from '../test/fixtures.ts'
import { isPermanentError, mergeReadings } from './merge.ts'
import type { OutboxItem } from './db.ts'

const pending = (id: string, measuredAt: string): OutboxItem => ({
  kind: 'insert',
  attempts: 0,
  reading: { ...makeReading({ id, measuredAt }), patientId: 'p' },
})

describe('mergeReadings', () => {
  it('shows readings still waiting on the phone, marked pending', () => {
    const merged = mergeReadings([makeReading({ id: 'a', measuredAt: '2026-12-21T07:00:00+02:00' })], [pending('b', '2026-12-21T08:00:00+02:00')])
    expect(merged.map((r) => [r.id, r.syncState])).toEqual([
      ['a', 'synced'],
      ['b', 'pending'],
    ])
  })

  it('never shows a reading twice once the server has it', () => {
    const r = makeReading({ id: 'a', measuredAt: '2026-12-21T07:00:00+02:00' })
    const merged = mergeReadings([r], [pending('a', r.measuredAt)])
    expect(merged).toHaveLength(1)
    expect(merged[0].syncState).toBe('synced')
  })

  it('applies a removal that has not reached the server yet', () => {
    const r = makeReading({ id: 'a', measuredAt: '2026-12-21T07:00:00+02:00' })
    const merged = mergeReadings([r], [{ kind: 'void', readingId: 'a', reason: 'typo', attempts: 0 }])
    expect(merged[0]).toMatchObject({ status: 'voided', syncState: 'pending' })
  })
})

describe('isPermanentError', () => {
  it('retries network trouble but not data the server refused', () => {
    expect(isPermanentError(null)).toBe(false)
    expect(isPermanentError({ status: 0 })).toBe(false) // offline
    expect(isPermanentError({ code: '42501' })).toBe(true) // not allowed
    expect(isPermanentError({ code: '23514' })).toBe(true) // rule broken
    expect(isPermanentError({ code: 'P0002' })).toBe(true) // not found
    expect(isPermanentError({ code: '40001' })).toBe(false) // conflict: retry
  })
})
