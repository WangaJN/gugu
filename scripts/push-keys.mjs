// Generate a VAPID key pair for Web Push (uses Node's built-in crypto).
//
//   node scripts/push-keys.mjs
//
// PUBLIC key  -> VITE_VAPID_PUBLIC_KEY (app) and VAPID_PUBLIC_KEY (functions)
// PRIVATE key -> VAPID_PRIVATE_KEY, as a Supabase SECRET only. Never in the
//                app, never in Git. Anyone with it could send notifications
//                to Grandma's phone as if they were us.
//
// Make the keys ONCE per environment. Changing them later means every phone
// must subscribe again (it happens automatically when the app is opened).

import { createECDH } from 'node:crypto'

const ecdh = createECDH('prime256v1')
ecdh.generateKeys()
const b64url = (buffer) => buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

if (process.argv.includes('--env')) {
  // Machine-readable form, used by scripts/local-setup.sh
  console.log(`VAPID_PUBLIC_KEY=${b64url(ecdh.getPublicKey())}`)
  console.log(`VAPID_PRIVATE_KEY=${b64url(ecdh.getPrivateKey())}`)
} else {
  console.log('Public key (safe to share):')
  console.log(b64url(ecdh.getPublicKey()))
  console.log('\nPrivate key (SECRET — store only in Supabase secrets):')
  console.log(b64url(ecdh.getPrivateKey()))
}
