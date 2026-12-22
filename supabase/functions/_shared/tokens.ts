// Random secrets and their hashes.
//
// We hand the RAW token to the person (inside a QR code or an encrypted
// push message) and store only its SHA-256 HASH. A hash is one-way: from
// the database row you can check a token, but you can't recreate it.

function toBase64Url(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// 32 random bytes = 256 bits: impossible to guess.
export function createToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)))
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

// Tokens we created are always 43 URL-safe characters. Anything else is
// rejected before touching the database.
export function looksLikeToken(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)
}

// A strong random password for Grandma's account. Nobody ever types it —
// she signs in with the one-time set-up QR code instead. 256 random bits;
// must stay under bcrypt's 72-character limit and contain a letter and digit.
export function createUnusablePassword(): string {
  return `a1-${createToken()}`
}
