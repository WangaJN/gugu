// send-manual-reminder — any active owner/caregiver can nudge Grandma now.
// Limited to once every 2 minutes, so a double-click can't spam her phone.

import { withSupabase } from 'npm:@supabase/server@1'
import { fail, json } from '../_shared/http.ts'
import { findMembership } from '../_shared/access.ts'
import { sendToPatient } from '../_shared/push.ts'
import { message } from '../_shared/messages.ts'

const COOLDOWN_MS = 2 * 60_000

export default {
  fetch: withSupabase({ auth: 'user' }, async (_req, ctx) => {
    const admin = ctx.supabaseAdmin
    const callerId = ctx.userClaims?.id
    if (!callerId) return fail('Not signed in', 401)

    const membership = await findMembership(admin, callerId)
    if (!membership || (membership.role !== 'owner' && membership.role !== 'caregiver')) {
      return fail('Not allowed', 403)
    }

    const { data: settings } = await admin
      .from('reminder_settings')
      .select('last_manual_reminder_at')
      .eq('patient_id', membership.patientId)
      .maybeSingle()
    const last = settings?.last_manual_reminder_at ? new Date(settings.last_manual_reminder_at).getTime() : 0
    if (Date.now() - last < COOLDOWN_MS) return fail('A reminder was just sent. Please wait a moment.', 429)

    const { data: patient } = await admin
      .from('patients')
      .select('preferred_language')
      .eq('id', membership.patientId)
      .single()
    const lang = patient?.preferred_language ?? 'en'

    await admin
      .from('reminder_settings')
      .update({ last_manual_reminder_at: new Date().toISOString() })
      .eq('patient_id', membership.patientId)

    const result = await sendToPatient(admin, membership.patientId, {
      title: message(lang, 'reminderTitle'),
      body: message(lang, 'manualBody'),
      tag: 'manual-reminder',
      url: '/',
      actions: [{ action: 'open', title: message(lang, 'open') }],
    })

    if (!result.configured) return fail('Push notifications are not set up on the server yet', 503)
    if (result.sent === 0) return fail("Couldn't reach Grandma's phone (notifications may be off)", 502)
    return json({ ok: true, sent: result.sent })
  }),
}
