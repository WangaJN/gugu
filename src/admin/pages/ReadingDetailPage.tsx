import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useAdminAuth } from '../auth.tsx'
import { useAsync } from '../useAsync.ts'
import { correctReading, fetchAuditForReading, fetchNames, fetchPatient, fetchReading, setReadingStatus } from '../data.ts'
import type { AuditEntry } from '../data.ts'
import { checkReadingInput, formatReading } from '../../lib/readingInput.ts'
import { getLocalParts, zonedDateTimeToIso } from '../../lib/time.ts'
import { errorMessage } from '../../lib/supabase.ts'
import type { MealType, MeasurementType } from '../../types.ts'
import { MEAL_LABEL, MEASUREMENT_LABEL, SOURCE_LABEL, formatDateTime } from '../format.ts'

// The fields whose changes we show in the history.
const TRACKED: { key: string; label: string; format?: (v: unknown, tz: string) => string }[] = [
  { key: 'value_mmol_l', label: 'Value', format: (v) => `${formatReading(Number(v))} mmol/L` },
  { key: 'measurement_type', label: 'Type', format: (v) => MEASUREMENT_LABEL[v as MeasurementType] ?? String(v) },
  { key: 'meal_type', label: 'Meal', format: (v) => (v ? MEAL_LABEL[String(v)] : 'not recorded') },
  { key: 'measured_at', label: 'Time taken', format: (v, tz) => formatDateTime(String(v), tz) },
  { key: 'notes', label: 'Note', format: (v) => (v ? String(v) : '(none)') },
  { key: 'status', label: 'Status', format: (v) => (v === 'voided' ? 'Removed' : 'Active') },
]

function changesIn(entry: AuditEntry, tz: string): string[] {
  if (!entry.old_row) return []
  return TRACKED.filter(({ key }) => String(entry.old_row?.[key] ?? '') !== String(entry.new_row[key] ?? '')).map(
    ({ key, label, format }) => {
      const show = (v: unknown) => (format ? format(v, tz) : String(v))
      return `${label}: ${show(entry.old_row?.[key])} → ${show(entry.new_row[key])}`
    },
  )
}

export function ReadingDetailPage() {
  const { readingId } = useParams()
  const { patientId, isOwner } = useAdminAuth()
  const [editing, setEditing] = useState(false)

  const { data, error, loading, reload } = useAsync(async () => {
    const [detail, audit, patient, names] = await Promise.all([
      fetchReading(readingId!),
      fetchAuditForReading(readingId!),
      fetchPatient(patientId!),
      fetchNames(),
    ])
    return { ...detail, audit, patient, names }
  }, [readingId, patientId])

  if (loading && !data) return <p className="admin-loading">Loading…</p>
  if (error || !data) return <p className="form-error">Could not load this reading: {error}</p>

  const { reading, audit, patient, names, voidReason } = data
  const tz = patient.timeZone
  const original = audit.find((a) => a.action === 'insert')

  return (
    <div className="page">
      <p>
        <Link to="/admin/readings">← All readings</Link>
      </p>
      <h1>
        {formatReading(reading.valueMmolL)} mmol/L · {MEASUREMENT_LABEL[reading.measurementType]}
        {reading.status === 'voided' && <span className="badge"> Removed</span>}
      </h1>

      <dl className="facts">
        <dt>Taken at</dt>
        <dd>{formatDateTime(reading.measuredAt, tz)}</dd>
        <dt>Received by server</dt>
        <dd>{formatDateTime(reading.receivedAt, tz)}</dd>
        <dt>Meal</dt>
        <dd>{reading.mealType ? MEAL_LABEL[reading.mealType] : 'Not recorded'}</dd>
        <dt>Source</dt>
        <dd>{SOURCE_LABEL[reading.source]}</dd>
        <dt>Entered by</dt>
        <dd>{reading.createdBy ? names.get(reading.createdBy) ?? 'Unknown' : '—'}</dd>
        <dt>Note</dt>
        <dd>{reading.notes ?? '—'}</dd>
        {original && Number(original.new_row.value_mmol_l) !== reading.valueMmolL && (
          <>
            <dt>Original value</dt>
            <dd>{formatReading(Number(original.new_row.value_mmol_l))} mmol/L</dd>
          </>
        )}
        {voidReason && (
          <>
            <dt>Removed because</dt>
            <dd>{voidReason}</dd>
          </>
        )}
        <dt>Version</dt>
        <dd>{reading.version}</dd>
      </dl>

      {isOwner && !editing && (
        <button type="button" className="btn" onClick={() => setEditing(true)}>
          Correct or remove…
        </button>
      )}
      {isOwner && editing && (
        <CorrectionForm
          readingId={reading.id}
          version={reading.version}
          status={reading.status}
          timeZone={tz}
          initial={{
            value: formatReading(reading.valueMmolL),
            type: reading.measurementType,
            meal: reading.mealType ?? '',
            date: getLocalParts(new Date(reading.measuredAt), tz).dateKey,
            time: getLocalParts(new Date(reading.measuredAt), tz).timeText,
            notes: reading.notes ?? '',
          }}
          onDone={() => {
            setEditing(false)
            reload()
          }}
          onCancel={() => setEditing(false)}
        />
      )}

      <h2>History (audit trail)</h2>
      <ol className="audit">
        {audit.map((entry) => (
          <li key={entry.id}>
            <strong>{formatDateTime(entry.changed_at, tz)}</strong> —{' '}
            {entry.changed_by ? names.get(entry.changed_by) ?? 'Unknown' : 'System'}{' '}
            {entry.action === 'insert' ? `recorded ${formatReading(Number(entry.new_row.value_mmol_l))} mmol/L` : 'changed:'}
            {changesIn(entry, tz).length > 0 && (
              <ul>
                {changesIn(entry, tz).map((change) => (
                  <li key={change}>{change}</li>
                ))}
              </ul>
            )}
            {entry.reason && <div className="muted">Reason: {entry.reason}</div>}
          </li>
        ))}
      </ol>
    </div>
  )
}

type CorrectionFormProps = {
  readingId: string
  version: number
  status: 'active' | 'voided'
  timeZone: string
  initial: { value: string; type: MeasurementType; meal: MealType | ''; date: string; time: string; notes: string }
  onDone: () => void
  onCancel: () => void
}

// Every correction needs a reason, and keeps the old values in the audit
// trail. The `version` check stops two people overwriting each other.
function CorrectionForm({ readingId, version, status, timeZone, initial, onDone, onCancel }: CorrectionFormProps) {
  const [form, setForm] = useState(initial)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (key: keyof typeof initial, value: string) => setForm((f) => ({ ...f, [key]: value }))

  async function run(action: () => Promise<void>) {
    if (!reason.trim()) {
      setError('Please give a reason — it is kept in the history.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await action()
      onDone()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  function save(event: FormEvent) {
    event.preventDefault()
    const check = checkReadingInput(form.value)
    if (!check.ok) {
      setError('Enter a reading like 7.6')
      return
    }
    void run(() =>
      correctReading({
        readingId,
        expectedVersion: version,
        valueMmolL: check.value,
        measurementType: form.type,
        mealType: form.meal || null,
        measuredAt: zonedDateTimeToIso(form.date, form.time, timeZone),
        notes: form.notes.trim() || null,
        reason: reason.trim(),
      }),
    )
  }

  return (
    <form className="panel form form--inline" onSubmit={save} aria-label="Correct this reading">
      <label>
        Value (mmol/L)
        <input inputMode="decimal" value={form.value} onChange={(e) => set('value', e.target.value)} />
      </label>
      <label>
        Type
        <select value={form.type} onChange={(e) => set('type', e.target.value)}>
          <option value="before">Before meal</option>
          <option value="after">After meal</option>
        </select>
      </label>
      <label>
        Meal
        <select value={form.meal} onChange={(e) => set('meal', e.target.value)}>
          <option value="">Not recorded</option>
          <option value="breakfast">Breakfast</option>
          <option value="lunch">Lunch</option>
          <option value="dinner">Dinner</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label>
        Date
        <input type="date" value={form.date} onChange={(e) => set('date', e.target.value)} />
      </label>
      <label>
        Time
        <input type="time" value={form.time} onChange={(e) => set('time', e.target.value)} />
      </label>
      <label>
        Note
        <input maxLength={500} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
      </label>
      <label className="form--full">
        Reason for the change (required)
        <input required maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button type="submit" className="btn" disabled={busy}>
          Save correction
        </button>
        <button
          type="button"
          className="btn btn--ghost"
          disabled={busy}
          onClick={() => void run(() => setReadingStatus(readingId, version, status === 'voided' ? 'active' : 'voided', reason.trim()))}
        >
          {status === 'voided' ? 'Restore reading' : 'Remove reading'}
        </button>
        <button type="button" className="btn btn--ghost" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
