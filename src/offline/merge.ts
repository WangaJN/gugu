// Combine what the server has with what's still waiting on the phone.
// Pure function (no storage, no network): easy to test.

import type { Reading } from '../types.ts'
import type { OutboxItem } from './db.ts'

export function mergeReadings(serverReadings: Reading[], outbox: OutboxItem[]): Reading[] {
  const byId = new Map(serverReadings.map((reading) => [reading.id, reading]))

  for (const item of outbox) {
    if (item.kind === 'insert' && !byId.has(item.reading.id)) {
      const { patientId: _patientId, ...reading } = item.reading
      void _patientId
      byId.set(reading.id, { ...reading, receivedAt: null, createdBy: null, syncState: 'pending' })
    }
  }

  // Apply voids that haven't reached the server yet.
  for (const item of outbox) {
    if (item.kind === 'void') {
      const reading = byId.get(item.readingId)
      if (reading) byId.set(reading.id, { ...reading, status: 'voided', syncState: 'pending' })
    }
  }

  return [...byId.values()].sort((a, b) => Date.parse(a.measuredAt) - Date.parse(b.measuredAt))
}

// Is this a temporary problem (no internet, server busy) worth retrying,
// or a permanent rejection (the server says the data is not allowed)?
export function isPermanentError(error: { code?: string; status?: number } | null): boolean {
  if (!error) return false
  // Postgres error classes: 22 = bad data, 23 = rule broken, 42 = not
  // allowed, P0 = refused by one of our own database functions.
  if (error.code && /^(22|23|42|P0)/.test(error.code)) return true
  return false
}

export const MAX_ATTEMPTS = 5
