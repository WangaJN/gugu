// usePatientData — everything Grandma's app needs, in one custom hook.
//
// OFFLINE-FIRST: on start we show what's stored on the phone straight away,
// then quietly fetch fresh data. New readings go into the phone's OUTBOX
// first and are sent when possible, so nothing is lost without internet.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import i18n from '../i18n/index.ts'
import { config } from '../config.ts'
import { supabase } from '../lib/supabase.ts'
import { patientFromRow, readingFromRow, slotFromRow } from '../data/mappers.ts'
import type { PatientRow, ReadingRow, SlotRow } from '../data/mappers.ts'
import type { NewReading, Patient, Reading, ScheduleSlot } from '../types.ts'
import {
  addToOutbox,
  clearCache,
  countFailed,
  listOutbox,
  readCache,
  writeCache,
} from '../offline/db.ts'
import type { OutboxItem } from '../offline/db.ts'
import { mergeReadings } from '../offline/merge.ts'
import { syncOutbox } from '../offline/sync.ts'
import { ensurePushSubscription, hasPushSubscription, notificationPermission } from '../pwa/push.ts'

export type Phase = 'loading' | 'not-set-up' | 'needs-internet' | 'caregiver-account' | 'ready'

const HISTORY_DAYS = 60
const RETRY_MS = 60_000

type LoadResult = 'ok' | 'offline' | 'no-access' | 'caregiver-account'

export function usePatientData() {
  const [phase, setPhase] = useState<Phase>('loading')
  const [patient, setPatient] = useState<Patient | null>(null)
  const [slots, setSlots] = useState<ScheduleSlot[]>([])
  const [serverReadings, setServerReadings] = useState<Reading[]>([])
  const [outbox, setOutbox] = useState<OutboxItem[]>([])
  const [failedCount, setFailedCount] = useState(0)
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null)

  // useRef: values that must survive re-renders but don't redraw the screen.
  const patientRef = useRef<Patient | null>(null)
  const syncing = useRef(false)

  // Derived data: server readings + those still waiting on the phone.
  const readings = useMemo(() => mergeReadings(serverReadings, outbox), [serverReadings, outbox])

  const applyPatient = useCallback((value: Patient | null) => {
    patientRef.current = value
    setPatient(value)
  }, [])

  const loadFromServer = useCallback(async (): Promise<LoadResult> => {
    const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
    // An expired login can't be renewed without internet: that's "offline",
    // NOT "access removed". Only trust "signed out" while online.
    if (sessionError) return 'offline'
    const userId = sessionData.session?.user.id
    if (!userId) return navigator.onLine ? 'no-access' : 'offline'

    const { data: memberships, error: memberError } = await supabase
      .from('patient_members')
      .select('patient_id, role')
      .eq('user_id', userId)
    if (memberError) return 'offline'
    const member = memberships.find((m) => m.role === 'patient')
    // A caregiver signed in on this browser: don't touch their session.
    if (!member && memberships.length > 0) return 'caregiver-account'
    if (!member) return 'no-access'

    const since = new Date(Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000).toISOString()
    const [patientRes, slotsRes, readingsRes] = await Promise.all([
      supabase.from('patients').select('*').eq('id', member.patient_id).maybeSingle(),
      supabase.from('schedule_slots').select('*').eq('patient_id', member.patient_id),
      supabase
        .from('readings')
        .select('*')
        .eq('patient_id', member.patient_id)
        .gte('measured_at', since)
        .order('measured_at', { ascending: true }),
    ])
    if (patientRes.error || slotsRes.error || readingsRes.error) return 'offline'
    // Signed in, but the security rules show no patient: access was removed.
    if (!patientRes.data) return 'no-access'

    const freshPatient = patientFromRow(patientRes.data as PatientRow)
    const freshSlots = (slotsRes.data as SlotRow[]).map(slotFromRow)
    const freshReadings = (readingsRes.data as ReadingRow[]).map(readingFromRow)

    applyPatient(freshPatient)
    setSlots(freshSlots)
    setServerReadings(freshReadings)
    await writeCache({ patient: freshPatient, slots: freshSlots, readings: freshReadings })
    return 'ok'
  }, [applyPatient])

  // Access was removed (e.g. lost phone). Clear the cached copy of her data.
  // Readings never sent are KEPT in the outbox — never silently discarded.
  const forgetThisPhone = useCallback(async () => {
    await clearCache()
    await supabase.auth.signOut({ scope: 'local' })
    applyPatient(null)
    setPhase('not-set-up')
  }, [applyPatient])

  // Send the outbox, refresh, and report the phone's health.
  const sync = useCallback(async () => {
    if (syncing.current) return
    syncing.current = true
    try {
      const result = await syncOutbox()
      setOutbox(await listOutbox())
      setFailedCount(await countFailed())

      const loaded = await loadFromServer()
      if (loaded === 'no-access') {
        await forgetThisPhone()
        return
      }
      if (loaded === 'caregiver-account') {
        setPhase('caregiver-account')
        return
      }
      if (loaded !== 'ok') return

      const now = new Date().toISOString()
      setLastSyncAt(now)
      await writeCache({ lastSyncAt: now })

      // Keep the server's language (used for notifications) in step.
      const current = patientRef.current
      if (current && current.preferredLanguage !== i18n.language && (i18n.language === 'en' || i18n.language === 've')) {
        await supabase.rpc('set_my_language', { p_language: i18n.language })
      }

      const pushOk = notificationPermission() === 'granted' ? await ensurePushSubscription() : false
      await supabase.rpc('report_device_status', {
        p_pending_count: result.remaining,
        p_synced: result.remaining === 0,
        p_notification_permission: notificationPermission(),
        p_push_subscribed: pushOk || (await hasPushSubscription()),
        p_schedule_fetched: true,
        p_app_version: config.appVersion,
        p_user_agent: navigator.userAgent,
      })
    } catch {
      // Network trouble: we'll try again later. Nothing is lost — it's all
      // still in the outbox on the phone.
    } finally {
      syncing.current = false
    }
  }, [loadFromServer, forgetThisPhone])

  // Start-up: phone storage first, then the server.
  const start = useCallback(async () => {
    const { data, error } = await supabase.auth.getSession()
    const cached = await readCache()
    if (!data.session && !error && !cached.patient) {
      setPhase('not-set-up')
      return
    }

    setOutbox(await listOutbox())
    setFailedCount(await countFailed())
    if (cached.patient) {
      applyPatient(cached.patient)
      setSlots(cached.slots)
      setServerReadings(cached.readings)
      setLastSyncAt(cached.lastSyncAt)
      setPhase('ready')
    }

    const loaded = await loadFromServer().catch((): LoadResult => 'offline')
    if (loaded === 'no-access') {
      await forgetThisPhone()
      return
    }
    if (loaded === 'caregiver-account') {
      setPhase('caregiver-account')
      return
    }
    if (loaded === 'ok') setPhase('ready')
    else if (!cached.patient) setPhase('needs-internet')

    await sync()
  }, [applyPatient, loadFromServer, forgetThisPhone, sync])

  useEffect(() => {
    // Safety net: if start-up fails unexpectedly (e.g. phone storage is
    // blocked), show a message rather than "Loading…" forever.
    start().catch((error: unknown) => {
      console.error('Start-up failed', error)
      setPhase((current) => (current === 'loading' ? 'needs-internet' : current))
    })
  }, [start])

  // Retry when the internet comes back, when the app is reopened, and every
  // minute while something is waiting.
  useEffect(() => {
    const onOnline = () => void sync()
    const onVisible = () => {
      if (document.visibilityState === 'visible') void sync()
    }
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [sync])

  useEffect(() => {
    if (outbox.length === 0) return
    const timer = setInterval(() => void sync(), RETRY_MS)
    return () => clearInterval(timer)
  }, [outbox.length, sync])

  // ---- actions used by the screens ----

  const saveReading = useCallback(
    async (newReading: NewReading) => {
      const current = patientRef.current
      if (!current) return
      const pending = await listOutbox()
      if (pending.some((item) => item.kind === 'insert' && item.reading.id === newReading.id)) return
      await addToOutbox({
        kind: 'insert',
        attempts: 0,
        reading: {
          ...newReading,
          patientId: current.id,
          unit: 'mmol/L',
          status: 'active',
          source: 'app',
          mealType: null,
          notes: null,
          version: 1,
        },
      })
      setOutbox(await listOutbox())
      void sync()
    },
    [sync],
  )

  const voidReading = useCallback(
    async (readingId: string) => {
      await addToOutbox({ kind: 'void', readingId, reason: 'Removed by patient ("I made a mistake")', attempts: 0 })
      setOutbox(await listOutbox())
      void sync()
    },
    [sync],
  )

  return {
    phase,
    patient,
    slots,
    readings,
    pendingCount: outbox.filter((item) => item.kind === 'insert').length,
    failedCount,
    lastSyncAt,
    saveReading,
    voidReading,
    retry: start,
  }
}
