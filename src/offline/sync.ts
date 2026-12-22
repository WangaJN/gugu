// Send the outbox to the server, oldest first.
//
// SAFE TO REPEAT: every reading carries an id made on the phone, and we
// insert with "ON CONFLICT DO NOTHING". If the app crashes after the
// server saved a reading but before we removed it from the outbox, the
// next attempt is simply ignored by the server — never a duplicate.

import { supabase } from '../lib/supabase.ts'
import { listOutbox, moveToFailed, removeFromOutbox, updateOutboxItem } from './db.ts'
import type { OutboxItem } from './db.ts'
import { MAX_ATTEMPTS, isPermanentError } from './merge.ts'

export type SyncResult = {
  sent: number
  remaining: number
  reachedServer: boolean // did we talk to the server successfully at all?
}

async function sendItem(item: OutboxItem) {
  if (item.kind === 'insert') {
    const r = item.reading
    return supabase.from('readings').upsert(
      {
        id: r.id,
        patient_id: r.patientId,
        value_mmol_l: r.valueMmolL,
        unit: r.unit,
        measurement_type: r.measurementType,
        measured_at: r.measuredAt,
        source: 'app',
        status: 'active',
      },
      { onConflict: 'id', ignoreDuplicates: true },
    )
  }
  return supabase.rpc('void_my_reading', { p_reading_id: item.readingId, p_reason: item.reason })
}

export async function syncOutbox(): Promise<SyncResult> {
  const items = await listOutbox()
  let sent = 0
  let reachedServer = false

  for (const item of items) {
    const { error } = await sendItem(item)

    if (!error) {
      reachedServer = true
      sent++
      if (item.seq !== undefined) await removeFromOutbox(item.seq)
      continue
    }

    if (isPermanentError(error)) {
      reachedServer = true
      const attempts = item.attempts + 1
      if (attempts >= MAX_ATTEMPTS) {
        await moveToFailed({ ...item, attempts, lastError: `${error.code}: ${error.message}` })
      } else {
        await updateOutboxItem({ ...item, attempts, lastError: `${error.code}: ${error.message}` })
      }
      continue // try the next one
    }

    // Temporary problem (offline, server unreachable): stop and keep the
    // order — later items may depend on earlier ones (insert before void).
    break
  }

  return { sent, remaining: (await listOutbox()).length, reachedServer }
}
