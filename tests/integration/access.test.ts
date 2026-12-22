// END-TO-END ACCESS TESTS against the local Supabase (database + functions).
// These follow the real journeys: the owner registers, sets up Grandma's
// phone with a one-time code, approves a caregiver, then revokes access.
import { execSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it } from 'vitest'

const url = process.env.IT_URL!
const publishableKey = process.env.IT_PUBLISHABLE_KEY!
const secretKey = process.env.IT_SECRET_KEY!
const PASSWORD = 'local-test-password-123'

const newClient = () =>
  createClient(url, publishableKey, { auth: { persistSession: false, autoRefreshToken: false } })

// Call a server function the way the app does, returning status + JSON.
async function callFn(name: string, body: unknown, accessToken?: string, apikey = publishableKey) {
  const response = await fetch(`${url}/functions/v1/${name}`, {
    method: 'POST',
    headers: {
      apikey,
      'content-type': 'application/json',
      ...(accessToken ? { authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify(body ?? {}),
  })
  return { status: response.status, body: (await response.json().catch(() => null)) as Record<string, unknown> | null }
}

async function register(email: string, name: string) {
  const client = newClient()
  const { data, error } = await client.auth.signUp({ email, password: PASSWORD, options: { data: { display_name: name } } })
  if (error) throw error
  return { client, userId: data.user!.id, token: data.session!.access_token }
}

const sql = (query: string) =>
  execSync(`docker exec -i supabase_db_gugu psql -U postgres -tA -v ON_ERROR_STOP=1`, { input: query, encoding: 'utf8' }).trim()

let owner: Awaited<ReturnType<typeof register>>
let patientId: string
let grandma: SupabaseClient
let grandmaId: string

beforeAll(async () => {
  owner = await register('owner@example.test', 'Owner')
  patientId = sql(`select public.bootstrap_owner('owner@example.test', 'Gogo');`)
  // Sign in again so the session reflects the now-active account.
  await owner.client.auth.signInWithPassword({ email: 'owner@example.test', password: PASSWORD })
  owner.token = (await owner.client.auth.getSession()).data.session!.access_token
})

describe('setting up Grandma’s phone with a one-time code', () => {
  let token: string

  it('only the owner can create a set-up code', async () => {
    const stranger = await register('stranger@example.test', 'Stranger')
    const res = await callFn('create-phone-invite', { patientEmail: 'gogo@example.test' }, stranger.token)
    expect(res.status).toBe(403)
  })

  it('the owner gets a high-entropy code that expires in about 15 minutes', async () => {
    const res = await callFn('create-phone-invite', { patientEmail: 'gogo@example.test' }, owner.token)
    expect(res.status).toBe(200)
    token = res.body!.token as string
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const minutes = (new Date(res.body!.expiresAt as string).getTime() - Date.now()) / 60_000
    expect(minutes).toBeGreaterThan(14)
    expect(minutes).toBeLessThanOrEqual(15)
  })

  it('stores only a hash of the code, never the code itself', () => {
    const stored = sql(`select count(*) from public.invitations where token_hash = '${token}';`)
    expect(stored).toBe('0')
  })

  it('the code signs the phone in as Grandma', async () => {
    const res = await callFn('redeem-invite', { token })
    expect(res.status).toBe(200)
    grandma = newClient()
    const { data, error } = await grandma.auth.verifyOtp({ token_hash: res.body!.tokenHash as string, type: 'email' })
    expect(error).toBeNull()
    grandmaId = data.user!.id
    const { data: patients } = await grandma.from('patients').select('id, first_name')
    expect(patients).toEqual([{ id: patientId, first_name: 'Gogo' }])
  })

  it('the same code cannot be used twice', async () => {
    const res = await callFn('redeem-invite', { token })
    expect(res.status).toBe(410)
  })

  it('an expired code is refused', async () => {
    const fresh = await callFn('create-phone-invite', {}, owner.token)
    sql(`update public.invitations set expires_at = now() - interval '1 minute' where used_at is null;`)
    expect((await callFn('redeem-invite', { token: fresh.body!.token })).status).toBe(410)
  })

  it('a made-up code is refused', async () => {
    expect((await callFn('redeem-invite', { token: 'x'.repeat(43) })).status).toBe(410)
    expect((await callFn('redeem-invite', { token: 'short' })).status).toBe(410)
  })
})

describe('Grandma’s readings', () => {
  it('sending the same reading twice (e.g. after a dropped connection) saves it once', async () => {
    const reading = {
      id: crypto.randomUUID(),
      patient_id: patientId,
      value_mmol_l: 7.6,
      measurement_type: 'before',
      measured_at: new Date().toISOString(),
      source: 'app',
    }
    for (let i = 0; i < 2; i++) {
      const { error } = await grandma.from('readings').upsert(reading, { onConflict: 'id', ignoreDuplicates: true })
      expect(error).toBeNull()
    }
    const { count } = await grandma.from('readings').select('id', { count: 'exact', head: true }).eq('id', reading.id)
    expect(count).toBe(1)
  })
})

describe('caregiver approval and revocation', () => {
  let carer: Awaited<ReturnType<typeof register>>

  it('a new caregiver sees nothing until approved', async () => {
    carer = await register('carer@example.test', 'Carer')
    const { data } = await carer.client.from('readings').select('id')
    expect(data).toEqual([])
  })

  it('after the owner approves, they can see readings', async () => {
    const res = await callFn('manage-access', { action: 'approve', userId: carer.userId }, owner.token)
    expect(res.status).toBe(200)
    const { data } = await carer.client.from('readings').select('id')
    expect(data!.length).toBe(1)
  })

  it('a caregiver cannot approve or revoke anyone', async () => {
    const res = await callFn('manage-access', { action: 'revoke', userId: grandmaId }, carer.token)
    expect(res.status).toBe(403)
  })

  it('revoking signs them out and blocks them, even with their old session', async () => {
    const res = await callFn('manage-access', { action: 'revoke', userId: carer.userId }, owner.token)
    expect(res.status).toBe(200)
    // Their old access token may still be valid for up to an hour, but the
    // database checks the account status on every request:
    const { data } = await carer.client.from('readings').select('id')
    expect(data ?? []).toEqual([])
    const signIn = await newClient().auth.signInWithPassword({ email: 'carer@example.test', password: PASSWORD })
    expect(signIn.error).not.toBeNull()
  })

  it('revoking Grandma’s lost phone blocks it too', async () => {
    expect((await callFn('manage-access', { action: 'revoke', userId: grandmaId }, owner.token)).status).toBe(200)
    const { data } = await grandma.from('readings').select('id')
    expect(data ?? []).toEqual([])
    expect((await callFn('create-phone-invite', {}, owner.token)).status).toBe(409)
    // …and restoring brings it back.
    expect((await callFn('manage-access', { action: 'restore', userId: grandmaId }, owner.token)).status).toBe(200)
  })
})

describe('reminder functions', () => {
  it('the scheduler only accepts the server’s secret key', async () => {
    expect((await callFn('send-reminders', {})).status).toBe(401)
    const res = await callFn('send-reminders', {}, undefined, secretKey)
    expect(res.status).toBe(200)
    expect(res.body!.ok).toBe(true)
  })

  it('it creates today’s reminder slots', () => {
    expect(Number(sql(`select count(*) from public.reminder_occurrences;`))).toBeGreaterThan(0)
  })

  it('snooze needs the secret code from the notification', async () => {
    const occurrenceId = sql(`select id from public.reminder_occurrences limit 1;`)
    const res = await callFn('reminder-action', { action: 'snooze', occurrenceId, token: 'y'.repeat(43) })
    expect(res.status).toBe(403)
  })

  it('a manual reminder explains when the phone has no notifications', async () => {
    const res = await callFn('send-manual-reminder', {}, owner.token)
    expect(res.status).toBe(502)
  })
})
