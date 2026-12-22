// create-phone-invite — OWNER ONLY.
// Creates Grandma's login account the first time (with the email you made
// for her), then issues a one-time set-up code, valid 15 minutes, shown as
// a QR code on your screen. Only the code's HASH is stored.

import { withSupabase } from 'npm:@supabase/server@1'
import { fail, json, readJson } from '../_shared/http.ts'
import { findMembership } from '../_shared/access.ts'
import { createToken, createUnusablePassword, sha256Hex } from '../_shared/tokens.ts'

const VALID_MINUTES = 15

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    const admin = ctx.supabaseAdmin
    const callerId = ctx.userClaims?.id
    if (!callerId) return fail('Not signed in', 401)

    const membership = await findMembership(admin, callerId)
    if (!membership || membership.role !== 'owner') return fail('Only the owner can set up a phone', 403)
    const patientId = membership.patientId

    const body = await readJson(req)
    const patientEmail = typeof body.patientEmail === 'string' ? body.patientEmail.trim().toLowerCase() : ''

    // Does Grandma already have an account?
    const { data: existing } = await admin
      .from('patient_members')
      .select('user_id, profiles!inner(status, email)')
      .eq('patient_id', patientId)
      .eq('role', 'patient')
      .maybeSingle()

    if (existing) {
      const status = (existing.profiles as unknown as { status: string }).status
      if (status !== 'active') {
        return fail("Grandma's access is switched off. Restore it on the People page first.", 409)
      }
    } else {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(patientEmail)) {
        return fail("Enter Grandma's email address to create her account", 422)
      }
      const { data: patient } = await admin.from('patients').select('first_name').eq('id', patientId).single()
      const { data: created, error } = await admin.auth.admin.createUser({
        email: patientEmail,
        password: createUnusablePassword(),
        email_confirm: true,
        app_metadata: { kind: 'patient' }, // users can't set app_metadata themselves
        user_metadata: { display_name: patient?.first_name ?? 'Patient' },
      })
      if (error || !created.user) {
        console.error('create-phone-invite: createUser failed:', error?.message) // no email in logs
        return fail(error?.message.includes('already') ? 'That email already has an account' : 'Could not create the account', 409)
      }
      // Mark the profile as Grandma's (active patient). Auth adds app_metadata
      // after the sign-up trigger has run, so we set it explicitly here.
      const { error: profileError } = await admin
        .from('profiles')
        .update({ kind: 'patient', status: 'active', status_changed_at: new Date().toISOString(), status_changed_by: callerId })
        .eq('id', created.user.id)
      if (profileError) return fail('Could not set up the account', 500)
      const { error: linkError } = await admin
        .from('patient_members')
        .insert({ patient_id: patientId, user_id: created.user.id, role: 'patient' })
      if (linkError) return fail('Could not link the account', 500)
    }

    // Cancel any earlier unused codes: only the newest QR code works.
    await admin
      .from('invitations')
      .update({ revoked_at: new Date().toISOString() })
      .eq('patient_id', patientId)
      .is('used_at', null)
      .is('revoked_at', null)

    const token = createToken()
    const expiresAt = new Date(Date.now() + VALID_MINUTES * 60_000)
    const { error: inviteError } = await admin.from('invitations').insert({
      patient_id: patientId,
      token_hash: await sha256Hex(token),
      created_by: callerId,
      expires_at: expiresAt.toISOString(),
    })
    if (inviteError) return fail('Could not create the set-up code', 500)

    // The raw token is returned ONCE, to the owner's screen, and never stored.
    return json({ token, expiresAt: expiresAt.toISOString() })
  }),
}
