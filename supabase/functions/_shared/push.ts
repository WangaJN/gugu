import webpush from 'npm:web-push@3'
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'

// VAPID keys identify OUR server to Google's push service. The private key
// is a secret (Supabase secrets only); the public key is also given to the
// app so the phone knows which server may message it.
let configured = false
function configure(): boolean {
  if (configured) return true
  const publicKey = Deno.env.get('VAPID_PUBLIC_KEY')
  const privateKey = Deno.env.get('VAPID_PRIVATE_KEY')
  const subject = Deno.env.get('VAPID_SUBJECT') // e.g. "mailto:you@example.com"
  if (!publicKey || !privateKey || !subject) {
    console.warn('Push is not configured (missing VAPID_* secrets)')
    return false
  }
  webpush.setVapidDetails(subject, publicKey, privateKey)
  configured = true
  return true
}

export type PushPayload = {
  title: string
  body: string
  tag: string // same tag = replaces the previous notification instead of stacking
  url: string
  actions?: { action: string; title: string }[]
  occurrenceId?: string
  actionToken?: string
}

type SubscriptionRow = { id: string; endpoint: string; p256dh: string; auth: string }

// Send to every active subscription of a patient. Returns how many worked.
export async function sendToPatient(
  admin: SupabaseClient,
  patientId: string,
  payload: PushPayload,
): Promise<{ sent: number; failed: number; configured: boolean }> {
  if (!configure()) return { sent: 0, failed: 0, configured: false }

  const { data: subscriptions } = await admin
    .from('push_subscriptions')
    .select('id, endpoint, p256dh, auth')
    .eq('patient_id', patientId)
    .eq('active', true)

  let sent = 0
  let failed = 0

  for (const sub of (subscriptions ?? []) as SubscriptionRow[]) {
    try {
      await webpush.sendNotification(
        { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
        JSON.stringify(payload),
        // TTL: if the phone is off, the push service keeps it this long.
        // urgency 'high' asks Android to deliver promptly even in Doze.
        { TTL: 60 * 60, urgency: 'high' },
      )
      sent++
      await admin
        .from('push_subscriptions')
        .update({ last_success_at: new Date().toISOString(), last_error: null })
        .eq('id', sub.id)
    } catch (error) {
      failed++
      const status = (error as { statusCode?: number }).statusCode
      // 404/410 = the browser threw this subscription away (e.g. app
      // uninstalled, permission revoked). Stop using it.
      const gone = status === 404 || status === 410
      await admin
        .from('push_subscriptions')
        .update({
          active: !gone,
          last_error: `HTTP ${status ?? 'error'}`,
          last_error_at: new Date().toISOString(),
        })
        .eq('id', sub.id)
    }
  }

  return { sent, failed, configured: true }
}
