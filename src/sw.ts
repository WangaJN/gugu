/// <reference lib="webworker" />
// The SERVICE WORKER: a script the browser runs in the background, separate
// from the page. It can work while the app is closed. We use it to:
//   1. keep a copy of the app's files, so the app opens without internet
//   2. receive push messages and show reminder notifications
//   3. handle taps on those notifications (open the app / remind me later)
//
// It CANNOT see the page's variables or Grandma's login — only what we
// put in the (encrypted) push message.

import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'

declare let self: ServiceWorkerGlobalScope

// 1. Offline files. `__WB_MANIFEST` is replaced at build time with the
//    list of the app's files and their fingerprints. Health DATA is not
//    cached here — the app keeps that in IndexedDB.
precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()
// Any page address (/, /setup, /admin/...) is answered with the app shell.
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')))

// The page asks us to switch to a new version (see useRegisterSW).
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting()
})

type PushData = {
  title?: string
  body?: string
  tag?: string
  url?: string
  occurrenceId?: string
  actionToken?: string
  actions?: { action: string; title: string }[]
}

// 2. A push message arrived from our server.
self.addEventListener('push', (event) => {
  let data: PushData = {}
  try {
    data = (event.data?.json() as PushData) ?? {}
  } catch {
    data = { body: event.data?.text() }
  }

  const options = {
    body: data.body ?? '',
    tag: data.tag, // same tag replaces the old notification: no pile-up
    renotify: true, // …but still make a sound/vibration when it's replaced
    requireInteraction: true, // stay visible until she taps it
    icon: '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    data: { url: data.url ?? '/', occurrenceId: data.occurrenceId, actionToken: data.actionToken },
    actions: data.actions ?? [],
  } as NotificationOptions

  // waitUntil: "keep me alive until this is done".
  event.waitUntil(self.registration.showNotification(data.title ?? 'Gugu', options))
})

// 3. She tapped the notification or one of its buttons.
self.addEventListener('notificationclick', (event) => {
  const notification = event.notification
  notification.close()
  const { url = '/', occurrenceId, actionToken } = (notification.data ?? {}) as PushData

  if (event.action === 'snooze' && occurrenceId && actionToken) {
    event.waitUntil(
      fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/reminder-action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
        body: JSON.stringify({ action: 'snooze', occurrenceId, token: actionToken }),
      }).catch(() => undefined), // offline: nothing more we can do
    )
    return
  }

  // Open the app (or bring it to the front if it's already open).
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        if (new URL(client.url).origin === self.location.origin) {
          await client.focus()
          return
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})
