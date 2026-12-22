// "Add to home screen" support (Chrome on Android).
//
// Chrome fires `beforeinstallprompt` when the app is installable. We keep
// that event so a big button can show the install dialog later.
// (Not every browser supports this; there, use the browser menu instead.)

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault() // we'll show our own button instead
    deferred = event as InstallPromptEvent
    listeners.forEach((notify) => notify())
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    listeners.forEach((notify) => notify())
  })
}

export function canInstall(): boolean {
  return deferred !== null
}

export function onInstallAvailabilityChange(notify: () => void): () => void {
  listeners.add(notify)
  return () => listeners.delete(notify)
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  return outcome === 'accepted'
}

// Is the app currently running as an installed app (from the home screen)?
export function isInstalled(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(display-mode: standalone)').matches
}
