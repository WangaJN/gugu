import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import QRCode from 'qrcode'
import { useAdminAuth } from '../auth.tsx'
import { useAsync } from '../useAsync.ts'
import { createPhoneInvite, fetchDeviceStatus, fetchPatient, fetchPeople, fetchSettings, fetchSlots, updatePatient } from '../data.ts'
import type { PatientUpdate } from '../data.ts'
import { errorMessage } from '../../lib/supabase.ts'
import { PhoneHealth } from '../components/PhoneHealth.tsx'
import { useNow } from '../../hooks/useNow.ts'

export function PatientPage() {
  const { patientId } = useAdminAuth()
  const now = useNow(60_000)
  const { data, error, loading, reload } = useAsync(async () => {
    const [patient, devices, people, slotsInfo, settings] = await Promise.all([
      fetchPatient(patientId!),
      fetchDeviceStatus(patientId!),
      fetchPeople(patientId!),
      fetchSlots(patientId!),
      fetchSettings(patientId!),
    ])
    return { patient, devices, patientAccount: people.find((p) => p.role === 'patient') ?? null, slotsInfo, settings }
  }, [patientId])

  if (loading && !data) return <p className="admin-loading">Loading…</p>
  if (error || !data) return <p className="form-error">Could not load: {error}</p>

  return (
    <div className="page">
      <h1>Patient &amp; phone</h1>
      <PatientSettingsForm key={data.patient.id + data.patient.firstName} patientId={patientId!} initial={data.patient} onSaved={reload} />
      <PhoneSetup hasAccount={Boolean(data.patientAccount)} accountStatus={data.patientAccount?.status ?? null} accountEmail={data.patientAccount?.email ?? null} />
      <section className="panel" aria-labelledby="ph-h">
        <h2 id="ph-h">Phone status</h2>
        <PhoneHealth
          devices={data.devices}
          timeZone={data.patient.timeZone}
          scheduleChangedAt={[data.slotsInfo.lastChanged, data.settings.updated_at].sort().at(-1) ?? null}
          now={now}
        />
        <p className="muted">To switch off a lost phone, go to the People page and revoke Grandma’s account.</p>
      </section>
    </div>
  )
}

type PatientForm = {
  firstName: string
  preferredLanguage: 'en' | 've'
  matchWindowMinutes: number
  typoGuardMin: number
  typoGuardMax: number
  reviewRangeLow: number | null
  reviewRangeHigh: number | null
  reviewRangeSource: string | null
}

function PatientSettingsForm({ patientId, initial, onSaved }: { patientId: string; initial: PatientForm; onSaved: () => void }) {
  const [form, setForm] = useState({
    firstName: initial.firstName,
    language: initial.preferredLanguage,
    window: String(initial.matchWindowMinutes),
    guardMin: String(initial.typoGuardMin),
    guardMax: String(initial.typoGuardMax),
    low: initial.reviewRangeLow === null ? '' : String(initial.reviewRangeLow),
    high: initial.reviewRangeHigh === null ? '' : String(initial.reviewRangeHigh),
    source: initial.reviewRangeSource ?? '',
  })
  const [message, setMessage] = useState<string | null>(null)
  const set = (key: keyof typeof form, value: string) => setForm((f) => ({ ...f, [key]: value }))

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const low = form.low.trim() === '' ? null : Number(form.low)
    const high = form.high.trim() === '' ? null : Number(form.high)
    if ((low !== null || high !== null) && !form.source.trim()) {
      setMessage('A review range must say which healthcare professional supplied it.')
      return
    }
    const changes: PatientUpdate = {
      first_name: form.firstName.trim(),
      preferred_language: form.language,
      match_window_minutes: Number(form.window),
      typo_guard_min: Number(form.guardMin),
      typo_guard_max: Number(form.guardMax),
      review_range_low: low,
      review_range_high: high,
      review_range_source: low === null && high === null ? null : form.source.trim(),
    }
    try {
      await updatePatient(patientId, changes)
      setMessage('Saved.')
      onSaved()
    } catch (e) {
      setMessage(errorMessage(e))
    }
  }

  return (
    <section className="panel" aria-labelledby="pt-h">
      <h2 id="pt-h">Patient settings</h2>
      <form className="form form--inline" onSubmit={handleSubmit}>
        <label>
          First name (shown in her greeting)
          <input required maxLength={60} value={form.firstName} onChange={(e) => set('firstName', e.target.value)} />
        </label>
        <label>
          Language for her notifications
          <select value={form.language} onChange={(e) => set('language', e.target.value)}>
            <option value="ve">Tshivenda</option>
            <option value="en">English</option>
          </select>
        </label>
        <label>
          Count a reading for a slot within (minutes)
          <input type="number" min={15} max={240} value={form.window} onChange={(e) => set('window', e.target.value)} />
        </label>
        <fieldset className="form--full">
          <legend>Typo check (asks Grandma to double-check; not a medical range)</legend>
          <label>
            Below
            <input type="number" step="0.1" min={0.1} value={form.guardMin} onChange={(e) => set('guardMin', e.target.value)} />
          </label>
          <label>
            Above
            <input type="number" step="0.1" value={form.guardMax} onChange={(e) => set('guardMax', e.target.value)} />
          </label>
        </fieldset>
        <fieldset className="form--full">
          <legend>Review range — only from a healthcare professional (optional)</legend>
          <p className="muted">
            Readings outside this range are flagged for caregivers on the dashboard and by email. Grandma is never
            told. Leave empty if no clinician has given a range.
          </p>
          <label>
            Low (mmol/L)
            <input type="number" step="0.1" min={0.1} value={form.low} onChange={(e) => set('low', e.target.value)} />
          </label>
          <label>
            High (mmol/L)
            <input type="number" step="0.1" min={0.1} value={form.high} onChange={(e) => set('high', e.target.value)} />
          </label>
          <label>
            Supplied by (name and date)
            <input maxLength={200} value={form.source} onChange={(e) => set('source', e.target.value)} placeholder="e.g. Dr Ndou, 12 Jan 2027" />
          </label>
        </fieldset>
        <button type="submit" className="btn">
          Save settings
        </button>
        {message && <p role="status">{message}</p>}
      </form>
    </section>
  )
}

// Show a one-time QR code that signs Grandma's phone in.
function PhoneSetup({ hasAccount, accountStatus, accountEmail }: { hasAccount: boolean; accountStatus: string | null; accountEmail: string | null }) {
  const [email, setEmail] = useState('')
  const [invite, setInvite] = useState<{ url: string; expiresAt: string; qr: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)

  // Count down to the code's expiry, and hide it when it expires.
  useEffect(() => {
    if (!invite) return
    const tick = () => {
      const left = Math.max(0, Math.round((new Date(invite.expiresAt).getTime() - Date.now()) / 1000))
      setSecondsLeft(left)
      if (left === 0) setInvite(null)
    }
    tick()
    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [invite])

  async function create(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { token, expiresAt } = await createPhoneInvite(hasAccount ? undefined : email.trim())
      // The code goes after "#" so it is never sent to any server or log.
      const url = `${window.location.origin}/setup#t=${token}`
      const qr = await QRCode.toDataURL(url, { width: 320, margin: 2, errorCorrectionLevel: 'M' })
      setInvite({ url, expiresAt, qr })
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="panel" aria-labelledby="setup-h">
      <h2 id="setup-h">Set up Grandma’s phone</h2>
      {accountStatus === 'disabled' ? (
        <p>Grandma’s access is switched off. Restore it on the People page first.</p>
      ) : invite ? (
        <div className="qr">
          <img src={invite.qr} width={320} height={320} alt="QR code that sets up Grandma’s phone" />
          <ol>
            <li>On Grandma’s phone, open the camera (or Chrome’s QR scanner) and scan this code.</li>
            <li>Open the link in <strong>Chrome</strong>. The phone signs in by itself.</li>
            <li>Tap “Add to home screen”, then “Turn on reminders”.</li>
          </ol>
          <p role="timer">
            This code works once and expires in {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}.
          </p>
          <p className="muted">Don’t send a photo of this code to anyone — whoever scans it gets Grandma’s access.</p>
          <button type="button" className="btn btn--ghost" onClick={() => setInvite(null)}>
            Hide code
          </button>
        </div>
      ) : (
        <form className="form form--inline" onSubmit={create}>
          {hasAccount ? (
            <p>
              Grandma’s account: {accountEmail}. Making a new code cancels any earlier unused code. Phones already set
              up stay signed in.
            </p>
          ) : (
            <label>
              Grandma’s email address (the one you created for her)
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
          )}
          <button type="submit" className="btn" disabled={busy}>
            {busy ? 'Creating…' : 'Show set-up QR code (valid 15 minutes)'}
          </button>
        </form>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
