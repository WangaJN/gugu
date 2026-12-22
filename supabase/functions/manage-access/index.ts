// manage-access — OWNER ONLY. Approve, revoke or restore an account.
//
// Revoke does three things, so a lost phone or leaked password stops
// working quickly:
//   1. profile status -> 'disabled'  (security rules stop all data access)
//   2. "ban" the login               (no new sessions, refresh tokens fail)
//   3. switch off push subscriptions and unused set-up codes

import { withSupabase } from 'npm:@supabase/server@1'
import { fail, json, readJson } from '../_shared/http.ts'
import { findMembership } from '../_shared/access.ts'

const FOREVER = '876000h' // 100 years

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    const admin = ctx.supabaseAdmin
    const callerId = ctx.userClaims?.id
    if (!callerId) return fail('Not signed in', 401)

    const membership = await findMembership(admin, callerId)
    if (!membership || membership.role !== 'owner') return fail('Only the owner can manage access', 403)

    const body = await readJson(req)
    const action = body.action
    const userId = typeof body.userId === 'string' ? body.userId : ''
    if (!/^[0-9a-f-]{36}$/.test(userId)) return fail('Unknown user', 422)
    if (userId === callerId) return fail("You can't change your own access", 422)

    const { data: profile } = await admin.from('profiles').select('id, kind, status').eq('id', userId).maybeSingle()
    if (!profile) return fail('Unknown user', 404)

    const stamp = { status_changed_at: new Date().toISOString(), status_changed_by: callerId }

    if (action === 'approve') {
      if (profile.kind !== 'caregiver' || profile.status !== 'pending') return fail('Only pending caregivers can be approved', 409)
      await admin.from('profiles').update({ status: 'active', ...stamp }).eq('id', userId)
      await admin
        .from('patient_members')
        .upsert({ patient_id: membership.patientId, user_id: userId, role: 'caregiver' }, { onConflict: 'patient_id,user_id' })
      return json({ ok: true })
    }

    // For revoke/restore the person must belong to the owner's patient
    // (or be a pending sign-up, which can also be declined).
    const { data: target } = await admin
      .from('patient_members')
      .select('role')
      .eq('patient_id', membership.patientId)
      .eq('user_id', userId)
      .maybeSingle()
    if (!target && profile.status !== 'pending') return fail('Unknown user', 404)
    if (target?.role === 'owner') return fail("The owner's access can't be changed here", 409)

    if (action === 'revoke') {
      await admin.from('profiles').update({ status: 'disabled', ...stamp }).eq('id', userId)
      const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: FOREVER })
      if (error) return fail('Access was switched off, but signing out failed. Try again.', 500)
      await admin.from('push_subscriptions').update({ active: false }).eq('user_id', userId)
      if (target?.role === 'patient') {
        await admin
          .from('invitations')
          .update({ revoked_at: new Date().toISOString() })
          .eq('patient_id', membership.patientId)
          .is('used_at', null)
          .is('revoked_at', null)
      }
      return json({ ok: true })
    }

    if (action === 'restore') {
      if (!target) return fail('Approve this person instead', 409)
      const { error } = await admin.auth.admin.updateUserById(userId, { ban_duration: 'none' })
      if (error) return fail('Could not restore access', 500)
      await admin.from('profiles').update({ status: 'active', ...stamp }).eq('id', userId)
      return json({ ok: true })
    }

    return fail('Unknown action', 422)
  }),
}
