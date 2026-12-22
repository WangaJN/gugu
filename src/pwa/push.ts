// Push notifications on Grandma's phone.
//
// 1. The browser asks her permission (must follow a tap — browsers block
//    permission pop-ups that appear on their own).
// 2. The browser creates a SUBSCRIPTION: a private address at Google's
//    push service plus encryption keys, tied to our server's public VAPID key.
// 3. We save the subscription in our database; the server uses it to send.

import { config } from '../config.ts'
import { supabase } from '../lib/supabase.ts'

export type PermissionState = 'granted' | 'denied' | 'default' | 'unsupported'

export function pushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window &&
    Boolean(config.vapidPublicKey)
  )
}

export function notificationPermission(): PermissionState {
  if (!pushSupported()) return 'unsupported'
  return Notification.permission
}

// The VAPID key is "base64url" text; the browser wants raw bytes.
function base64UrlToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = (base64Url + '='.repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(padded)
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

// navigator.serviceWorker.ready waits forever if no service worker is
// registered (e.g. some dev set-ups), so give up after a few seconds.
async function readyRegistration(timeoutMs = 5000): Promise<ServiceWorkerRegistration | null> {
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ])
}

export async function hasPushSubscription(): Promise<boolean> {
  if (!pushSupported()) return false
  const registration = await readyRegistration()
  return Boolean(registration && (await registration.pushManager.getSubscription()))
}

// Make sure this phone is subscribed and the server knows about it.
// Safe to call every time the app opens (it re-sends the same details).
export async function ensurePushSubscription(): Promise<boolean> {
  if (notificationPermission() !== 'granted') return false
  const registration = await readyRegistration()
  if (!registration) return false

  let subscription = await registration.pushManager.getSubscription()
  subscription ??= await registration.pushManager.subscribe({
    userVisibleOnly: true, // every push must show a notification (browser rule)
    applicationServerKey: base64UrlToBytes(config.vapidPublicKey),
  })

  const json = subscription.toJSON()
  const { error } = await supabase.rpc('register_push_subscription', {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
    p_user_agent: navigator.userAgent,
  })
  return !error
}

// Called from the "Turn on reminders" button.
export async function enableReminders(): Promise<PermissionState> {
  if (!pushSupported()) return 'unsupported'
  const permission = await Notification.requestPermission()
  if (permission === 'granted') await ensurePushSubscription()
  return permission
}
