import { useMemo, useState } from 'react'
import { useAdminAuth } from '../auth.tsx'
import { useAsync } from '../useAsync.ts'
import { addReadings, fetchPatient, fetchReadings } from '../data.ts'
import { parseImportCsv } from '../../lib/importRecords.ts'
import type { ImportRow } from '../../lib/importRecords.ts'
import { formatReading } from '../../lib/readingInput.ts'
import { errorMessage } from '../../lib/supabase.ts'
import { formatDateTime } from '../format.ts'

// Import historical PAPER records. Nothing is saved until the caregiver has
// reviewed the rows and ticked the ones to keep. Rows marked REVIEW (hard to
// read) start unticked. Imported readings are labelled "Historical (paper)".
export function ImportPage() {
  const { patientId } = useAdminAuth()
  const patient = useAsync(() => fetchPatient(patientId!), [patientId])
  const tz = patient.data?.timeZone ?? 'Africa/Johannesburg'

  const [text, setText] = useState('')
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [duplicates, setDuplicates] = useState<Set<number>>(new Set())
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const parsed = useMemo(() => (text.trim() ? parseImportCsv(text, tz) : { rows: [] as ImportRow[], error: null }), [text, tz])

  async function preview(newText: string) {
    setText(newText)
    setMessage(null)
    const { rows } = newText.trim() ? parseImportCsv(newText, tz) : { rows: [] }
    // Spot rows that are already in the database (same time and value).
    const valid = rows.filter((r) => r.measuredAt)
    const times = valid.map((r) => r.measuredAt!).sort()
    const existing = times.length ? await fetchReadings(patientId!, times[0], new Date(new Date(times.at(-1)!).getTime() + 1).toISOString()) : []
    const dupes = new Set(
      valid
        .filter((r) => existing.some((e) => e.measuredAt.slice(0, 16) === new Date(r.measuredAt!).toISOString().slice(0, 16) && e.valueMmolL === r.value))
        .map((r) => r.line),
    )
    setDuplicates(dupes)
    setSelected(new Set(valid.filter((r) => !r.needsReview && !dupes.has(r.line)).map((r) => r.line)))
  }

  async function importSelected() {
    const rows = parsed.rows.filter((r) => selected.has(r.line) && r.measuredAt && r.value !== null && r.measurementType)
    if (rows.length === 0) return
    if (!window.confirm(`Save ${rows.length} historical readings? They will be labelled as imported from paper.`)) return
    setBusy(true)
    try {
      await addReadings(
        rows.map((r) => ({
          patientId: patientId!,
          valueMmolL: r.value!,
          measurementType: r.measurementType!,
          mealType: null,
          measuredAt: r.measuredAt!,
          notes: ['Imported from paper record', r.note].filter(Boolean).join(' — ').slice(0, 500),
          source: 'historical_import' as const,
        })),
      )
      setMessage(`Saved ${rows.length} readings.`)
      setText('')
      setSelected(new Set())
    } catch (e) {
      setMessage(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const toggle = (line: number) =>
    setSelected((s) => {
      const next = new Set(s)
      if (next.has(line)) next.delete(line)
      else next.add(line)
      return next
    })

  return (
    <div className="page">
      <h1>Import paper records</h1>
      <p>
        Paste CSV text or choose a CSV file. Columns: <code>date</code> (YYYY-MM-DD), <code>time</code> (HH:MM),{' '}
        <code>value</code>, <code>measurement_type</code> (before/after), optional <code>confidence</code> (REVIEW
        for hard-to-read rows) and <code>note</code>. The file is read on this computer — it is not uploaded.
      </p>
      <label>
        CSV file
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (file) await preview(await file.text())
          }}
        />
      </label>
      <label className="form--full">
        …or paste here
        <textarea rows={6} value={text} onChange={(e) => void preview(e.target.value)} />
      </label>

      {parsed.error && <p className="form-error">{parsed.error}</p>}
      {message && <p role="status" className="admin-notice">{message}</p>}

      {parsed.rows.length > 0 && (
        <>
          <p>
            {parsed.rows.length} rows · {selected.size} ticked to import. Rows marked ⚠ need checking against the
            paper before you tick them.
          </p>
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Import</th>
                  <th scope="col">Line</th>
                  <th scope="col">Date &amp; time</th>
                  <th scope="col">Value</th>
                  <th scope="col">Type</th>
                  <th scope="col">Note / problems</th>
                </tr>
              </thead>
              <tbody>
                {parsed.rows.map((r) => {
                  const usable = r.problems.length === 0
                  return (
                    <tr key={r.line} className={r.needsReview ? 'needs-review' : undefined}>
                      <td>
                        <input
                          type="checkbox"
                          aria-label={`Import line ${r.line}`}
                          disabled={!usable}
                          checked={selected.has(r.line)}
                          onChange={() => toggle(r.line)}
                        />
                      </td>
                      <td>{r.line}</td>
                      <td>{r.measuredAt ? formatDateTime(r.measuredAt, tz) : `${r.date} ${r.time}`}</td>
                      <td className="num">{r.value === null ? '—' : formatReading(r.value)}</td>
                      <td>{r.measurementType ?? '—'}</td>
                      <td>
                        {r.needsReview && <span aria-hidden="true">⚠ </span>}
                        {duplicates.has(r.line) && <strong>Already imported. </strong>}
                        {r.problems.join('; ')} {r.note}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <button type="button" className="btn" disabled={busy || selected.size === 0} onClick={() => void importSelected()}>
            {busy ? 'Saving…' : `Import ${selected.size} ticked readings`}
          </button>
        </>
      )}
    </div>
  )
}
