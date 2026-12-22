// send-reminders — called by pg_cron every 5 minutes (with the secret key).
//
// For each patient, for each enabled schedule slot TODAY:
//   reading already recorded?  -> mark "satisfied" (no reminder: no duplicates)
//   window has closed?         -> mark "missed" and raise a flag for caregivers
//   it's time (not quiet hrs)? -> send a push; repeat/snooze as configured
// Then: flag phones that stopped syncing / lost notification permission,
// and email caregivers about new flags.

import { withSupabase } from 'npm:@supabase/server@1'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { json } from '../_shared/http.ts'
import { sendToPatient } from '../_shared/push.ts'
import { message, slotName, dayPart } from '../_shared/messages.ts'
import { emailConfigured, sendEmail } from '../_shared/email.ts'
import { createToken, sha256Hex } from '../_shared/tokens.ts'
import { inQuietHours, localParts, matchReadingsToSlots, zonedTimeToUtc } from '../_shared/schedule.ts'

type Patient = {
  id: string
  first_name: string
  preferred_language: string
  time_zone: string
  match_window_minutes: number
}
type Settings = {
  reminders_enabled: boolean
  repeat_after_minutes: number
  max_repeats: number
  quiet_start: string | null
  quiet_end: string | null
}
type SlotRow = { id: string; meal: string; measurement_type: string; local_time: string }
type Occurrence = {
  id: string
  slot_id: string
  status: string
  send_count: number
  next_send_at: string | null
  reading_id: string | null
}

const MINUTE = 60_000
const DEVICE_SILENT_HOURS = 24

export default {
  fetch: withSupabase({ auth: 'secret' }, async (_req, ctx) => {
    const admin = ctx.supabaseAdmin
    const now = new Date()

    const { data: patients, error } = await admin
      .from('patients')
      .select('id, first_name, preferred_language, time_zone, match_window_minutes')
    if (error) return json({ error: error.message }, 500)

    const results = []
    for (const patient of (patients ?? []) as Patient[]) {
      results.push(await processPatient(admin, patient, now))
      await checkDevice(admin, patient.id, now)
    }
    const emailed = await emailNewFlags(admin)

    return json({ ok: true, at: now.toISOString(), results, emailed })
  }),
}

async function processPatient(admin: SupabaseClient, patient: Patient, now: Date) {
  const tz = patient.time_zone
  const today = localParts(now, tz)
  const windowMs = patient.match_window_minutes * MINUTE

  const [{ data: settingsRow }, { data: slotRows }] = await Promise.all([
    admin.from('reminder_settings').select('*').eq('patient_id', patient.id).maybeSingle(),
    admin.from('schedule_slots').select('id, meal, measurement_type, local_time').eq('patient_id', patient.id).eq('enabled', true),
  ])
  const settings = settingsRow as Settings | null
  const slots = (slotRows ?? []) as SlotRow[]
  if (slots.length === 0) return { patient: patient.id, slots: 0 }

  // Today's active readings (a generous UTC range, then filtered by local date).
  const dayStart = zonedTimeToUtc(today.date, '00:00', tz)
  const { data: readings } = await admin
    .from('readings')
    .select('id, measurement_type, measured_at')
    .eq('patient_id', patient.id)
    .eq('status', 'active')
    .gte('measured_at', new Date(dayStart.getTime() - 3 * 60 * MINUTE).toISOString())
    .lte('measured_at', new Date(dayStart.getTime() + 27 * 60 * MINUTE).toISOString())
  const matches = matchReadingsToSlots(slots, readings ?? [], today.date, tz, patient.match_window_minutes)

  const { data: existingRows } = await admin
    .from('reminder_occurrences')
    .select('id, slot_id, status, send_count, next_send_at, reading_id')
    .eq('patient_id', patient.id)
    .eq('local_date', today.date)
  const existing = new Map(((existingRows ?? []) as Occurrence[]).map((o) => [o.slot_id, o]))

  const quiet = inQuietHours(today.minutes, settings?.quiet_start ?? null, settings?.quiet_end ?? null)
  const actions: string[] = []

  for (const slot of slots) {
    const scheduledFor = zonedTimeToUtc(today.date, slot.local_time, tz)
    const windowEnd = new Date(scheduledFor.getTime() + windowMs)
    let occ = existing.get(slot.id)

    if (!occ) {
      // Don't invent history: if this slot's window already closed before we
      // ever tracked it (e.g. the day the system was switched on), skip it.
      if (now > windowEnd) continue
      const { data: created } = await admin
        .from('reminder_occurrences')
        .upsert(
          { patient_id: patient.id, slot_id: slot.id, local_date: today.date, scheduled_for: scheduledFor.toISOString() },
          { onConflict: 'slot_id,local_date', ignoreDuplicates: false },
        )
        .select('id, slot_id, status, send_count, next_send_at, reading_id')
        .single()
      if (!created) continue
      occ = created as Occurrence
    }

    // 1. Already recorded -> satisfied (and close any "missed" flag).
    const readingId = matches.get(slot.id)
    if (readingId) {
      if (occ.status !== 'satisfied') {
        await admin.from('reminder_occurrences').update({ status: 'satisfied', reading_id: readingId, next_send_at: null }).eq('id', occ.id)
        // A late-synced reading resolves the "missed" flag. (acknowledged_by
        // stays empty, which the dashboard shows as "resolved automatically".)
        await admin
          .from('flags')
          .update({ acknowledged_at: now.toISOString() })
          .eq('occurrence_id', occ.id)
          .is('acknowledged_at', null)
        actions.push(`${slot.id}: satisfied`)
      }
      continue
    }

    if (occ.status === 'satisfied' || occ.status === 'missed') continue

    // 2. Window closed -> missed + flag.
    if (now > windowEnd) {
      await admin.from('reminder_occurrences').update({ status: 'missed', next_send_at: null }).eq('id', occ.id)
      await admin.from('flags').insert({
        patient_id: patient.id,
        kind: 'missed_reading',
        occurrence_id: occ.id,
        details: { slot: slotName('en', slot.measurement_type, slot.meal), local_date: today.date, local_time: slot.local_time.slice(0, 5) },
      }) // a duplicate is rejected by the unique index — that's fine
      actions.push(`${slot.id}: missed`)
      continue
    }

    // 3. Time to remind?
    if (!settings?.reminders_enabled || quiet || now < scheduledFor) continue

    const firstSend = occ.status === 'pending'
    const dueAgain =
      (occ.status === 'sent' || occ.status === 'snoozed') &&
      occ.next_send_at !== null &&
      new Date(occ.next_send_at) <= now
    if (!firstSend && !dueAgain) continue

    const actionToken = createToken()
    const lang = patient.preferred_language
    const slotText = slotName(lang, slot.measurement_type, slot.meal)
    const result = await sendToPatient(admin, patient.id, {
      title: message(lang, 'reminderTitle'),
      body: firstSend
        ? message(lang, 'reminderBody', { dayPart: dayPart(lang, today.hour), slot: slotText })
        : message(lang, 'repeatBody', { slot: slotText }),
      tag: `reading-${slot.id}`,
      url: '/',
      occurrenceId: occ.id,
      actionToken,
      actions: [
        { action: 'snooze', title: message(lang, 'snooze') },
        { action: 'open', title: message(lang, 'open') },
      ],
    })

    const sendCount = occ.send_count + 1
    const repeatsLeft = (settings.max_repeats ?? 0) - (sendCount - 1)
    await admin
      .from('reminder_occurrences')
      .update({
        status: 'sent',
        send_count: sendCount,
        last_sent_at: now.toISOString(),
        next_send_at: repeatsLeft > 0 ? new Date(now.getTime() + settings.repeat_after_minutes * MINUTE).toISOString() : null,
        action_token_hash: await sha256Hex(actionToken),
      })
      .eq('id', occ.id)
    actions.push(`${slot.id}: sent (${result.sent} ok, ${result.failed} failed)`)
  }

  return { patient: patient.id, date: today.date, quiet, actions }
}

// Flag a phone that has gone silent, or can't receive notifications.
async function checkDevice(admin: SupabaseClient, patientId: string, now: Date) {
  const { data: devices } = await admin
    .from('device_status')
    .select('last_seen_at, notification_permission, push_subscribed')
    .eq('patient_id', patientId)
  if (!devices || devices.length === 0) return // phone not set up yet

  const newestSeen = Math.max(...devices.map((d) => new Date(d.last_seen_at as string).getTime()))
  if (now.getTime() - newestSeen > DEVICE_SILENT_HOURS * 60 * MINUTE) {
    await admin.from('flags').insert({
      patient_id: patientId,
      kind: 'phone_not_syncing',
      details: { last_seen_at: new Date(newestSeen).toISOString() },
    }) // the partial unique index keeps only one open flag
  }

  const canNotify = devices.some((d) => d.notification_permission === 'granted' && d.push_subscribed)
  const { count } = await admin
    .from('push_subscriptions')
    .select('id', { count: 'exact', head: true })
    .eq('patient_id', patientId)
    .eq('active', true)
  if (!canNotify || !count) {
    await admin.from('flags').insert({
      patient_id: patientId,
      kind: 'notifications_off',
      details: { permission: devices[0]?.notification_permission ?? 'unknown' },
    })
  }
}

const FLAG_TEXT: Record<string, string> = {
  missed_reading: 'A scheduled reading was not recorded',
  outside_review_range: 'A reading is outside the review range set by the clinician',
  phone_not_syncing: "Grandma's phone has not been in touch for over a day",
  notifications_off: "Reminders can't reach Grandma's phone (notifications off)",
}

// One digest email per patient for flags not yet emailed.
async function emailNewFlags(admin: SupabaseClient): Promise<number> {
  if (!emailConfigured()) return 0

  const since = new Date(Date.now() - 2 * 24 * 60 * MINUTE).toISOString()
  const { data: flags } = await admin
    .from('flags')
    .select('id, patient_id, kind, details, created_at')
    .is('emailed_at', null)
    .is('acknowledged_at', null)
    .gte('created_at', since)
  if (!flags || flags.length === 0) return 0

  let emailed = 0
  const byPatient = Map.groupBy(flags, (f) => f.patient_id as string)
  for (const [patientId, patientFlags] of byPatient) {
    const { data: members } = await admin
      .from('patient_members')
      .select('role, profiles!inner(email, status)')
      .eq('patient_id', patientId)
      .in('role', ['owner', 'caregiver'])
      .eq('profiles.status', 'active')
    const recipients = (members ?? [])
      .map((m) => (m.profiles as unknown as { email: string }).email)
      .filter(Boolean)

    const lines = patientFlags.map((f) => {
      const details = f.details as Record<string, string>
      const when = details.local_date ? ` (${details.slot ?? ''} ${details.local_date} ${details.local_time ?? ''})` : ''
      return `• ${FLAG_TEXT[f.kind as string] ?? f.kind}${when}`
    })
    const ok = await sendEmail(
      recipients,
      `Gugu tracker: ${patientFlags.length} item(s) need attention`,
      `Hello,\n\nThe following need your attention:\n\n${lines.join('\n')}\n\nPlease open the caregiver dashboard for details.\n\n— Gugu tracker (automatic message)`,
    )
    if (ok) {
      emailed += patientFlags.length
      await admin.from('flags').update({ emailed_at: new Date().toISOString() }).in('id', patientFlags.map((f) => f.id))
    }
  }
  return emailed
}
