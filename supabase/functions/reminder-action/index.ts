// reminder-action — the "Remind me later" button on a notification.
//
// The service worker that handles the button can't see Grandma's login,
// so the push message carried a one-off action token instead (push
// messages are end-to-end encrypted, so only her phone could read it).
// We check the token's hash against the reminder it belongs to.

import { withSupabase } from 'npm:@supabase/server@1'
import { fail, json, readJson } from '../_shared/http.ts'
import { looksLikeToken, sha256Hex } from '../_shared/tokens.ts'

export default {
  fetch: withSupabase({ auth: 'none' }, async (req, ctx) => {
    const admin = ctx.supabaseAdmin
    const body = await readJson(req)
    const occurrenceId = typeof body.occurrenceId === 'string' ? body.occurrenceId : ''
    if (body.action !== 'snooze' || !/^[0-9a-f-]{36}$/.test(occurrenceId) || !looksLikeToken(body.token)) {
      return fail('Invalid request', 422)
    }

    const { data: occ } = await admin
      .from('reminder_occurrences')
      .select('id, patient_id, status, action_token_hash')
      .eq('id', occurrenceId)
      .maybeSingle()
    if (!occ || occ.action_token_hash !== (await sha256Hex(body.token))) return fail('Invalid request', 403)
    if (occ.status === 'satisfied' || occ.status === 'missed') return json({ ok: true, ignored: true })

    const { data: settings } = await admin
      .from('reminder_settings')
      .select('snooze_minutes')
      .eq('patient_id', occ.patient_id)
      .maybeSingle()
    const minutes = settings?.snooze_minutes ?? 15

    await admin
      .from('reminder_occurrences')
      .update({
        status: 'snoozed',
        next_send_at: new Date(Date.now() + minutes * 60_000).toISOString(),
        action_token_hash: null, // single use
      })
      .eq('id', occ.id)

    return json({ ok: true, snoozedMinutes: minutes })
  }),
}
