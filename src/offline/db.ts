// Storage ON THE PHONE, using IndexedDB (the browser's built-in database).
//
// Why IndexedDB and not localStorage?
//   * it survives the app being closed or the phone restarting
//   * it's asynchronous (doesn't freeze the screen) and works in the
//     service worker too
//   * it stores structured objects, not just text
//
// Three "object stores" (like tables):
//   outbox  — readings/changes waiting to be sent to the server, in order
//   failed  — items the server rejected repeatedly (kept, never discarded)
//   cache   — the last data we got from the server, for starting offline
//
// PRIVACY: this data stays on Grandma's phone (protected by its screen
// lock) and is wiped when the phone's access is removed.

import { openDB } from 'idb'
import type { DBSchema, IDBPDatabase } from 'idb'
import type { Patient, Reading, ScheduleSlot } from '../types.ts'

export type PendingReading = Omit<Reading, 'syncState' | 'receivedAt' | 'createdBy'> & { patientId: string }

export type OutboxItem =
  | { seq?: number; kind: 'insert'; reading: PendingReading; attempts: number; lastError?: string }
  | { seq?: number; kind: 'void'; readingId: string; reason: string; attempts: number; lastError?: string }

export type CachedData = {
  patient: Patient | null
  slots: ScheduleSlot[]
  readings: Reading[]
  lastSyncAt: string | null
}

interface GuguDB extends DBSchema {
  outbox: { key: number; value: OutboxItem }
  failed: { key: number; value: OutboxItem & { failedAt: string } }
  cache: { key: string; value: unknown }
}

let dbPromise: Promise<IDBPDatabase<GuguDB>> | null = null

function db() {
  dbPromise ??= openDB<GuguDB>('gugu', 1, {
    upgrade(database) {
      database.createObjectStore('outbox', { keyPath: 'seq', autoIncrement: true })
      database.createObjectStore('failed', { keyPath: 'seq', autoIncrement: true })
      database.createObjectStore('cache')
    },
  })
  return dbPromise
}

// ---- outbox ----
export async function addToOutbox(item: OutboxItem): Promise<void> {
  await (await db()).add('outbox', item)
}

export async function listOutbox(): Promise<OutboxItem[]> {
  return (await db()).getAll('outbox') // in the order they were added
}

export async function removeFromOutbox(seq: number): Promise<void> {
  await (await db()).delete('outbox', seq)
}

export async function updateOutboxItem(item: OutboxItem): Promise<void> {
  await (await db()).put('outbox', item)
}

// Move an item the server keeps rejecting out of the way — but KEEP it.
export async function moveToFailed(item: OutboxItem): Promise<void> {
  const database = await db()
  const tx = database.transaction(['outbox', 'failed'], 'readwrite')
  if (item.seq !== undefined) await tx.objectStore('outbox').delete(item.seq)
  const { seq: _seq, ...rest } = item
  void _seq
  await tx.objectStore('failed').add({ ...rest, failedAt: new Date().toISOString() } as OutboxItem & { failedAt: string })
  await tx.done
}

export async function countFailed(): Promise<number> {
  return (await db()).count('failed')
}

// ---- cache ----
export async function readCache(): Promise<CachedData> {
  const database = await db()
  return {
    patient: ((await database.get('cache', 'patient')) as Patient | undefined) ?? null,
    slots: ((await database.get('cache', 'slots')) as ScheduleSlot[] | undefined) ?? [],
    readings: ((await database.get('cache', 'readings')) as Reading[] | undefined) ?? [],
    lastSyncAt: ((await database.get('cache', 'lastSyncAt')) as string | undefined) ?? null,
  }
}

export async function writeCache(data: Partial<CachedData>): Promise<void> {
  const database = await db()
  const tx = database.transaction('cache', 'readwrite')
  for (const [key, value] of Object.entries(data)) {
    await tx.store.put(value, key)
  }
  await tx.done
}

// Forget the cached copy of her data (access removed). The outbox and
// failed items are deliberately kept: unsent readings are never discarded.
export async function clearCache(): Promise<void> {
  await (await db()).clear('cache')
}
