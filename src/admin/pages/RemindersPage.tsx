import { useState } from 'react'
import type { FormEvent } from 'react'
import { useAdminAuth } from '../auth.tsx'
import { useAsync } from '../useAsync.ts'
import { fetchDeviceStatus, fetchOccurrences, fetchPatient, fetchSettings, fetchSlots, updateSettings, updateSlot } from '../data.ts'
import type { ReminderSettings } from '../data.ts'
import { sortSlots } from '../../lib/schedule.ts'
import { addDays, getLocalParts } from '../../lib/time.ts'
import { errorMessage } from '../../lib/supabase.ts'
import type { ScheduleSlot } from '../../types.ts'
import { capitalise, formatDateKey, formatDateTime } from '../format.ts'

const STATUS_TEXT: Record<string, string> = {
  pending: '○ Waiting',
  sent: '🔔 Reminder sent',
  snoozed: '⏰ Snoozed',
  satisfied: '✓ Recorded',
  missed: '✗ Missed',
}

export function RemindersPage() {
  const { patientId, isOwner } = useAdminAuth()
  const { data, error, loading, reload } = useAsync(async () => {
    const patient = await fetchPatient(patientId!)
    const since = addDays(getLocalParts(new Date(), patient.timeZone).dateKey, -6)
    const [slotsInfo, settings, devices, occurrences] = await Promise.all([
      fetchSlots(patientId!),
      fetchSettings(patientId!),
      fetchDeviceStatus(patientId!),
      fetchOccurrences(patientId!, since),
    ])
    return { patient, ...slotsInfo, settings, devices, occurrences }
  }, [patientId])

  if (loading && !data) return <p className="admin-loading">Loading…</p>
  if (error || !data) return <p className="form-error">Could not load reminders: {error}</p>

  const tz = data.patient.timeZone
  const changedAt = [data.lastChanged, data.settings.updated_at].sort().at(-1) ?? ''
  const phoneHasIt = data.devices.some((d) => d.schedule_fetched_at && d.schedule_fetched_at >= changedAt)
  const slotName = (id: string) => {
    const slot = data.slots.find((s) => s.id === id)
    return slot ? `${capitalise(slot.measurementType)} ${slot.meal}` : 'Removed slot'
  }

  return (
    <div className="page">
      <h1>Reminders</h1>
      <p className={phoneHasIt ? 'admin-notice' : 'admin-notice is-warning'} role="status">
        {data.devices.length === 0
          ? 'Grandma’s phone is not set up yet.'
          : phoneHasIt
            ? '✓ Grandma’s phone has the latest schedule.'
            : '⏳ Grandma’s phone hasn’t fetched the latest schedule yet (it does when the app is opened). Reminders themselves are sent by the server and already use it.'}
      </p>

      <section className="panel" aria-labelledby="slots-h">
        <h2 id="slots-h">Schedule</h2>
        <p className="muted">
          Times are in {tz}. These are the times you set — not medical advice. A reading counts for a slot if it is
          within {data.patient.matchWindowMinutes} minutes.
        </p>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Reading</th>
              <th scope="col">Time</th>
              <th scope="col">On</th>
            </tr>
          </thead>
          <tbody>
            {sortSlots(data.slots).map((slot) => (
              <SlotRow key={slot.id} slot={slot} editable={isOwner} onSaved={reload} />
            ))}
          </tbody>
        </table>
      </section>

      <SettingsForm settings={data.settings} patientId={patientId!} editable={isOwner} onSaved={reload} />

      <section className="panel" aria-labelledby="hist-h">
        <h2 id="hist-h">Last 7 days</h2>
        {data.occurrences.length === 0 ? (
          <p>No reminder history yet.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Reading</th>
                <th scope="col">Planned</th>
                <th scope="col">Result</th>
                <th scope="col">Reminders sent</th>
              </tr>
            </thead>
            <tbody>
              {[...data.occurrences].reverse().map((o) => (
                <tr key={o.id}>
                  <td>{formatDateKey(o.local_date)}</td>
                  <td>{slotName(o.slot_id)}</td>
                  <td>{formatDateTime(o.scheduled_for, tz).split(', ')[1]}</td>
                  <td>{STATUS_TEXT[o.status] ?? o.status}</td>
                  <td className="num">{o.send_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  )
}

function SlotRow({ slot, editable, onSaved }: { slot: ScheduleSlot; editable: boolean; onSaved: () => void }) {
  const [time, setTime] = useState(slot.localTime)
  const [error, setError] = useState<string | null>(null)
  const label = `${capitalise(slot.measurementType)} ${slot.meal}`

  async function save(changes: { local_time?: string; enabled?: boolean }) {
    setError(null)
    try {
      await updateSlot(slot.id, changes)
      onSaved()
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <tr>
      <th scope="row">{label}</th>
      <td>
        {editable ? (
          <>
            <input
              type="time"
              aria-label={`${label} time`}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              onBlur={() => time !== slot.localTime && void save({ local_time: time })}
            />
            {error && <span className="form-error"> {error}</span>}
          </>
        ) : (
          slot.localTime
        )}
      </td>
      <td>
        <input
          type="checkbox"
          aria-label={`${label} reminder on`}
          checked={slot.enabled}
          disabled={!editable}
          onChange={(e) => void save({ enabled: e.target.checked })}
        />
      </td>
    </tr>
  )
}

function SettingsForm({
  settings,
  patientId,
  editable,
  onSaved,
}: {
  settings: ReminderSettings
  patientId: string
  editable: boolean
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    reminders_enabled: settings.reminders_enabled,
    snooze_minutes: settings.snooze_minutes,
    repeat_after_minutes: settings.repeat_after_minutes,
    max_repeats: settings.max_repeats,
    quiet_start: settings.quiet_start?.slice(0, 5) ?? '',
    quiet_end: settings.quiet_end?.slice(0, 5) ?? '',
  })
  const [message, setMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (Boolean(form.quiet_start) !== Boolean(form.quiet_end)) {
      setMessage('Set both quiet-hours times, or neither.')
      return
    }
    try {
      await updateSettings(patientId, {
        ...form,
        quiet_start: form.quiet_start || null,
        quiet_end: form.quiet_end || null,
      })
      setMessage('Saved.')
      onSaved()
    } catch (e) {
      setMessage(errorMessage(e))
    }
  }

  return (
    <section className="panel" aria-labelledby="settings-h">
      <h2 id="settings-h">Reminder behaviour</h2>
      <form className="form form--inline" onSubmit={handleSubmit}>
        <fieldset disabled={!editable} className="form--inline">
          <label className="checkbox">
            <input type="checkbox" checked={form.reminders_enabled} onChange={(e) => setForm({ ...form, reminders_enabled: e.target.checked })} />
            Send reminders
          </label>
          <label>
            Repeat if no reading after (minutes)
            <input type="number" min={5} max={240} value={form.repeat_after_minutes} onChange={(e) => setForm({ ...form, repeat_after_minutes: Number(e.target.value) })} />
          </label>
          <label>
            Number of repeats
            <input type="number" min={0} max={5} value={form.max_repeats} onChange={(e) => setForm({ ...form, max_repeats: Number(e.target.value) })} />
          </label>
          <label>
            “Remind me later” waits (minutes)
            <input type="number" min={5} max={120} value={form.snooze_minutes} onChange={(e) => setForm({ ...form, snooze_minutes: Number(e.target.value) })} />
          </label>
          <label>
            Quiet hours start
            <input type="time" value={form.quiet_start} onChange={(e) => setForm({ ...form, quiet_start: e.target.value })} />
          </label>
          <label>
            Quiet hours end
            <input type="time" value={form.quiet_end} onChange={(e) => setForm({ ...form, quiet_end: e.target.value })} />
          </label>
          {editable && (
            <button type="submit" className="btn">
              Save
            </button>
          )}
        </fieldset>
        {message && <p role="status">{message}</p>}
      </form>
      <p className="muted">
        Reminders are normal phone notifications sent over the internet. They usually arrive within a minute, but
        the phone must be on and connected, and Android may delay them in battery-saving mode. They are not alarms.
      </p>
    </section>
  )
}
