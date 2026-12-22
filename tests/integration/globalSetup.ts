// Reads the local stack's URL and keys from `supabase status`, so no key is
// ever written into a file. Refuses to run against anything but localhost.
import { execSync } from 'node:child_process'

export default function setup() {
  const output = execSync('npx supabase status -o env', { encoding: 'utf8' })
  const env = Object.fromEntries(
    output
      .split('\n')
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => [m[1], m[2]]),
  )
  const url = env.API_URL ?? ''
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) {
    throw new Error(`Integration tests only run against local Supabase, not ${url}`)
  }
  process.env.IT_URL = url
  process.env.IT_PUBLISHABLE_KEY = env.PUBLISHABLE_KEY ?? env.ANON_KEY
  process.env.IT_SECRET_KEY = env.SECRET_KEY ?? env.SERVICE_ROLE_KEY
  process.env.IT_DB_URL = env.DB_URL
}
