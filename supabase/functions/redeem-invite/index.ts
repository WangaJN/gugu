// redeem-invite — called by Grandma's phone when it opens the set-up link.
// No login is possible yet, so this function checks the one-time code itself.
//
// The code is marked "used" in ONE atomic database statement
// ("update ... where not used and not expired"), so even two simultaneous
// attempts can't both succeed.

import { withSupabase } from 'npm:@supabase/server@1'
import { fail, json, readJson } from '../_shared/http.ts'
import { looksLikeToken, sha256Hex } from '../_shared/tokens.ts'

export default {
  fetch: withSupabase({ auth: 'none' }, async (req, ctx) => {
    const admin = ctx.supabaseAdmin
    const body = await readJson(req)

    // Same answer for every failure, so an attacker learns nothing.
    const invalid = () => fail('This set-up code is not valid any more. Ask for a new one.', 410)
    if (!looksLikeToken(body.token)) return invalid()

    const now = new Date().toISOString()
    const { data: used } = await admin
      .from('invitations')
      .update({ used_at: now })
      .eq('token_hash', await sha256Hex(body.token))
      .is('used_at', null)
      .is('revoked_at', null)
      .gt('expires_at', now)
      .select('patient_id')
      .maybeSingle()
    if (!used) return invalid()

    const { data: member } = await admin
      .from('patient_members')
      .select('user_id, profiles!inner(email, status)')
      .eq('patient_id', used.patient_id)
      .eq('role', 'patient')
      .maybeSingle()
    const profile = member?.profiles as unknown as { email: string; status: string } | undefined
    if (!member || !profile || profile.status !== 'active') return invalid()

    // Ask Supabase Auth for a one-time sign-in token for Grandma's account.
    // (generateLink does NOT send an email.) The phone exchanges it for a
    // normal, long-lived session using supabase.auth.verifyOtp().
    const { data: link, error } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email: profile.email,
    })
    if (error || !link.properties?.hashed_token) return fail('Could not sign in. Try a new code.', 500)

    return json({ tokenHash: link.properties.hashed_token })
  }),
}
