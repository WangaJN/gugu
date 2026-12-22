import { useState } from 'react'
import { Link } from 'react-router'
import { useAdminAuth } from '../auth.tsx'
import { useAsync } from '../useAsync.ts'
import {
  acknowledgeFlag,
  fetchDeviceStatus,
  fetchFlags,
  fetchLatestReading,
  fetchNames,
  fetchPatient,
  fetchReadings,
  fetchRecentAudit,
  fetchSettings,
  fetchSlots,
  sendManualReminder,
} from '../data.ts'
import { getLocalParts, timeToMinutes, zonedDateTimeToIso } from '../../lib/time.ts'
import { matchReadingsToSlots, sortSlots } from '../../lib/schedule.ts'
import { formatReading } from '../../lib/readingInput.ts'
import { useNow } from '../../hooks/useNow.ts'
import { MEASUREMENT_LABEL, SOURCE_LABEL, capitalise, formatDateTime, timeAgo } from '../format.ts'
import { FlagList } from '../components/FlagList.tsx'
import { PhoneHealth } from '../components/PhoneHealth.tsx'

export function DashboardPage() {
  const { patientId } = useAdminAuth()
  const now = useNow(60_000)
  const [reminderMessage, setReminderMessage] = useState<string | null>(null)

  const { data, error, loading, reload } = useAsync(async () => {
    const id = patientId!
    const patient = await fetchPatient(id)
    const today = getLocalParts(new Date(), patient.timeZone).dateKey
    const [slotsInfo, settings, todays, latest, flags, devices, audit, names] = await Promise.all([
      fetchSlots(id),
      fetchSettings(id),
      fetchReadings(id, zonedDateTimeToIso(today, '00:00', patient.timeZone)),
      fetchLatestReading(id),
      fetchFlags(id, true),
      fetchDeviceStatus(id),
      fetchRecentAudit(id, 8),
      fetchNames(),
    ])
    return { patient, today, ...slotsInfo, settings, todays, latest, flags, devices, audit, names }
  }, [patientId])

  if (loading && !data) return <p className="admin-loading">Loading…</p>
  if (error || !data) return <p className="form-error">Could not load the dashboard: {error}</p>

  const { patient, slots, settings, todays, latest, flags, devices, audit, names, lastChanged } = data
  const tz = patient.timeZone
  const local = getLocalParts(now, tz)
  const enabled = sortSlots(slots.filter((s) => s.enabled))
  const matched = matchReadingsToSlots(enabled, todays, data.today, patient.matchWindowMinutes, tz)
  const upcoming = enabled.filter((s) => !matched.has(s.id) && timeToMinutes(s.localTime) > local.minutesSinceMidnight)

  async function remindNow() {
    setReminderMessage('Sending…')
    try {
      await sendManualReminder()
      setReminderMessage('Reminder sent to Grandma’s phone.')
    } catch (e) {
      setReminderMessage(e instanceof Error ? e.message : 'Could not send the reminder.')
    }
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1>{patient.firstName}</h1>
        <div className="row">
          <button type="button" className="btn" onClick={() => void remindNow()}>
            Send reminder now
          </button>
          <button type="button" className="btn btn--ghost" onClick={reload}>
            Refresh
          </button>
        </div>
      </div>
      {reminderMessage && <p role="status" className="admin-notice">{reminderMessage}</p>}

      <div className="grid">
        <section className="panel" aria-labelledby="latest-h">
          <h2 id="latest-h">Latest reading</h2>
          {latest ? (
            <>
              <p className="big-number">
                {formatReading(latest.valueMmolL)} <span className="unit">mmol/L</span>
              </p>
              <p>
                {MEASUREMENT_LABEL[latest.measurementType]} · {formatDateTime(latest.measuredAt, tz)} ({timeAgo(latest.measuredAt, now)})
              </p>
              <p className="muted">Recorded by: {SOURCE_LABEL[latest.source]}</p>
            </>
          ) : (
            <p>No readings yet.</p>
          )}
        </section>

        <section className="panel" aria-labelledby="today-h">
          <h2 id="today-h">Today’s schedule</h2>
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Time</th>
                <th scope="col">Reading</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {enabled.map((slot) => {
                const reading = matched.get(slot.id)
                const windowClosed = timeToMinutes(slot.localTime) + patient.matchWindowMinutes < local.minutesSinceMidnight
                const status = reading ? `✓ ${formatReading(reading.valueMmolL)} mmol/L` : windowClosed ? '✗ Missed' : '○ Not yet'
                return (
                  <tr key={slot.id}>
                    <td>{slot.localTime}</td>
                    <td>
                      {capitalise(slot.measurementType)} {slot.meal}
                    </td>
                    <td>{status}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <p className="muted">
            Readings today: {todays.filter((r) => r.status === 'active').length}. Next reminder:{' '}
            {settings.reminders_enabled
              ? upcoming[0]
                ? `${capitalise(upcoming[0].measurementType)} ${upcoming[0].meal} at ${upcoming[0].localTime}`
                : 'none left today'
              : 'reminders are switched off'}
          </p>
        </section>

        <section className="panel" aria-labelledby="flags-h">
          <h2 id="flags-h">Needs attention ({flags.length})</h2>
          <FlagList
            flags={flags.slice(0, 6)}
            timeZone={tz}
            onAcknowledge={async (id) => {
              await acknowledgeFlag(id)
              reload()
            }}
          />
          <Link to="/admin/flags">All flags →</Link>
        </section>

        <section className="panel" aria-labelledby="phone-h">
          <h2 id="phone-h">Grandma’s phone</h2>
          <PhoneHealth devices={devices} timeZone={tz} scheduleChangedAt={[lastChanged, settings.updated_at].sort().at(-1) ?? null} now={now} />
        </section>

        <section className="panel panel--wide" aria-labelledby="activity-h">
          <h2 id="activity-h">Recent activity</h2>
          {audit.length === 0 ? (
            <p>No activity yet.</p>
          ) : (
            <ul className="activity">
              {audit.map((entry) => {
                const value = entry.new_row.value_mmol_l as number
                const who = entry.changed_by ? names.get(entry.changed_by) ?? 'Someone' : 'System'
                const what =
                  entry.action === 'insert'
                    ? `added ${formatReading(Number(value))} mmol/L`
                    : entry.new_row.status !== entry.old_row?.status
                      ? `${entry.new_row.status === 'voided' ? 'removed' : 'restored'} a reading`
                      : 'corrected a reading'
                return (
                  <li key={entry.id}>
                    <Link to={`/admin/readings/${entry.reading_id}`}>
                      {formatDateTime(entry.changed_at, tz)} — {who} {what}
                    </Link>
                    {entry.reason && <span className="muted"> ({entry.reason})</span>}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
