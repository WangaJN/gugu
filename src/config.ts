// Settings that differ between your laptop and the real website.
//
// They come from ENVIRONMENT VARIABLES in a `.env.local` file (never
// committed — see .env.example). Vite only exposes variables whose names
// start with VITE_, and it COPIES them into the JavaScript sent to every
// browser. So: only PUBLIC values here. Never a secret key.

function required(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(`Missing ${name}. Copy .env.example to .env.local and fill it in.`)
  }
  return value
}

export const config = {
  supabaseUrl: required('VITE_SUPABASE_URL', import.meta.env.VITE_SUPABASE_URL),
  // The PUBLISHABLE key is designed to be public: it only identifies the
  // project. Data is protected by login + Row Level Security, not by this.
  supabasePublishableKey: required(
    'VITE_SUPABASE_PUBLISHABLE_KEY',
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  ),
  // Public half of the push-notification key pair (safe to share).
  vapidPublicKey: import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '',
  appVersion: import.meta.env.VITE_APP_VERSION ?? 'dev',
}
