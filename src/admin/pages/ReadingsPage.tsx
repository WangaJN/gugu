import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useAdminAuth } from '../auth.tsx'
import { useAsync } from '../useAsync.ts'
import { fetchPatient, fetchReadings, fetchSlots } from '../data.ts'
import { addDays, getLocalParts, zonedDateTimeToIso } from '../../lib/time.ts'
import { mealForReading } from '../../lib/schedule.ts'
import { formatReading } from '../../lib/readingInput.ts'
import { downloadText, toCsv } from '../../lib/csv.ts'
import { MEAL_LABEL, MEASUREMENT_LABEL, SOURCE_LABEL, formatDateTime } from '../format.ts'
import { AddReadingForm } from '../components/AddReadingForm.tsx'
import { useNow } from '../../hooks/useNow.ts'

type Filters = {
  from: string
  to: string
  type: 'all' | 'before' | 'after'
  meal: 'all' | 'breakfast' | 'lunch' | 'dinner' | 'other'
  source: 'all' | 'app' | 'caregiver' | 'historical_import'
  showVoided: boolean
  search: string
}

export function ReadingsPage() {
  const { patientId, isOwner } = useAdminAuth()
  const [showAdd, setShowAdd] = useState(false)

  const base = useAsync(async () => {
    const patient = await fetchPatient(patientId!)
    const { slots } = await fetchSlots(patientId!)
    return { patient, slots }
  }, [patientId])

  const tz = base.data?.patient.timeZone ?? 'Africa/Johannesburg'
  const today = getLocalParts(useNow(60_000), tz).dateKey
  const [filters, setFilters] = useState<Filters>({
    from: addDays(today, -30),
    to: today,
    type: 'all',
    meal: 'all',
    source: 'all',
    showVoided: false,
    search: '',
  })
  const set = <K extends keyof Filters>(key: K, value: Filters[K]) => setFilters((f) => ({ ...f, [key]: value }))

  // Only the date range is sent to the database; the other filters run here.
  const readings = useAsync(
    () => fetchReadings(patientId!, zonedDateTimeToIso(filters.from, '00:00', tz), zonedDateTimeToIso(addDays(filters.to, 1), '00:00', tz)),
    [patientId, filters.from, filters.to, tz],
  )

  // FILTERING is derived data: recalculated only when its inputs change (useMemo).
  const rows = useMemo(() => {
    if (!readings.data || !base.data) return []
    const { patient, slots } = base.data
    const search = filters.search.trim().toLowerCase()
    return readings.data
      .map((reading) => ({ reading, meal: mealForReading(reading, slots, patient.matchWindowMinutes, tz) }))
      .filter(({ reading, meal }) => {
        if (!filters.showVoided && reading.status === 'voided') return false
        if (filters.type !== 'all' && reading.measurementType !== filters.type) return false
        if (filters.source !== 'all' && reading.source !== filters.source) return false
        if (filters.meal !== 'all' && meal.meal !== filters.meal) return false
        if (search && !`${formatReading(reading.valueMmolL)} ${reading.notes ?? ''}`.toLowerCase().includes(search)) return false
        return true
      })
  }, [readings.data, base.data, filters, tz])

  function exportCsv() {
    const csv = toCsv(
      ['date_time_local', 'value_mmol_l', 'unit', 'measurement_type', 'meal', 'meal_inferred', 'source', 'status', 'notes', 'received_at_local', 'id'],
      rows.map(({ reading, meal }) => [
        formatDateTime(reading.measuredAt, tz),
        reading.valueMmolL,
        reading.unit,
        reading.measurementType,
        meal.meal ?? '',
        meal.inferred ? 'yes' : 'no',
        reading.source,
        reading.status,
        reading.notes ?? '',
        formatDateTime(reading.receivedAt, tz),
        reading.id,
      ]),
    )
    downloadText(`readings_${filters.from}_to_${filters.to}.csv`, csv)
  }

  return (
    <div className="page">
      <div className="page-header">
        <h1>Readings</h1>
        <div className="row">
          <button type="button" className="btn" onClick={exportCsv} disabled={rows.length === 0}>
            Export CSV ({rows.length})
          </button>
          {isOwner && (
            <button type="button" className="btn btn--ghost" onClick={() => setShowAdd((v) => !v)}>
              {showAdd ? 'Close' : 'Add a reading'}
            </button>
          )}
        </div>
      </div>

      {showAdd && base.data && (
        <AddReadingForm
          patient={base.data.patient}
          onAdded={() => {
            setShowAdd(false)
            readings.reload()
          }}
        />
      )}

      <form className="filters" onSubmit={(e) => e.preventDefault()} aria-label="Filter readings">
        <label>
          From
          <input type="date" value={filters.from} max={filters.to} onChange={(e) => set('from', e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={filters.to} min={filters.from} onChange={(e) => set('to', e.target.value)} />
        </label>
        <label>
          Type
          <select value={filters.type} onChange={(e) => set('type', e.target.value as Filters['type'])}>
            <option value="all">All</option>
            <option value="before">Before meal</option>
            <option value="after">After meal</option>
          </select>
        </label>
        <label>
          Meal
          <select value={filters.meal} onChange={(e) => set('meal', e.target.value as Filters['meal'])}>
            <option value="all">All</option>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="other">Other</option>
          </select>
        </label>
        <label>
          Source
          <select value={filters.source} onChange={(e) => set('source', e.target.value as Filters['source'])}>
            <option value="all">All</option>
            <option value="app">Grandma (app)</option>
            <option value="caregiver">Caregiver</option>
            <option value="historical_import">Historical (paper)</option>
          </select>
        </label>
        <label>
          Search value or notes
          <input type="search" value={filters.search} onChange={(e) => set('search', e.target.value)} />
        </label>
        <label className="checkbox">
          <input type="checkbox" checked={filters.showVoided} onChange={(e) => set('showVoided', e.target.checked)} />
          Show removed readings
        </label>
      </form>

      {(readings.error || base.error) && <p className="form-error">Could not load readings: {readings.error ?? base.error}</p>}
      {readings.loading && <p className="admin-loading">Loading…</p>}

      <p className="muted">Meals in <em>italics</em> were worked out from the schedule (Grandma isn’t asked which meal).</p>
      <div className="table-scroll">
        <table className="table">
          <caption className="sr-only">Readings, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Date &amp; time</th>
              <th scope="col">Value (mmol/L)</th>
              <th scope="col">Type</th>
              <th scope="col">Meal</th>
              <th scope="col">Source</th>
              <th scope="col">Status</th>
              <th scope="col">Notes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ reading, meal }) => (
              <tr key={reading.id} className={reading.status === 'voided' ? 'is-voided' : undefined}>
                <td>
                  <Link to={`/admin/readings/${reading.id}`}>{formatDateTime(reading.measuredAt, tz)}</Link>
                </td>
                <td className="num">{formatReading(reading.valueMmolL)}</td>
                <td>{MEASUREMENT_LABEL[reading.measurementType]}</td>
                <td>{meal.meal ? meal.inferred ? <em>{MEAL_LABEL[meal.meal]}</em> : MEAL_LABEL[meal.meal] : '—'}</td>
                <td>{SOURCE_LABEL[reading.source]}</td>
                <td>{reading.status === 'voided' ? 'Removed' : reading.version > 1 ? 'Corrected' : 'Original'}</td>
                <td>{reading.notes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!readings.loading && rows.length === 0 && <p>No readings match these filters.</p>}
    </div>
  )
}
