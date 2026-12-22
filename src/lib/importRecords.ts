// Parse historical (paper) records for the caregiver's import screen.
// Nothing is saved here — the caregiver reviews every row first.
//
// Expected columns (header row required, order doesn't matter):
//   date (YYYY-MM-DD), time (HH:MM), value (or value_mmol_l),
//   measurement_type (before/after, "Before Meal"…),
//   optional: confidence (high/REVIEW), note (or notes, transcriber_note)

import type { MeasurementType } from '../types.ts'
import { parseCsv } from './csv.ts'
import { checkReadingInput } from './readingInput.ts'
import { zonedDateTimeToIso } from './time.ts'

export type ImportRow = {
  line: number // line in the file, for "line 12 has a problem"
  date: string
  time: string
  value: number | null
  measurementType: MeasurementType | null
  note: string
  needsReview: boolean // marked REVIEW, or a problem was found
  problems: string[]
  measuredAt: string | null
}

const COLUMN_NAMES: Record<string, string[]> = {
  date: ['date'],
  time: ['time'],
  value: ['value', 'value_mmol_l', 'reading'],
  type: ['measurement_type', 'type', 'before_after'],
  confidence: ['confidence'],
  note: ['note', 'notes', 'transcriber_note'],
}

function parseType(text: string): MeasurementType | null {
  const t = text.trim().toLowerCase()
  if (t.startsWith('before')) return 'before'
  if (t.startsWith('after')) return 'after'
  return null
}

export function parseImportCsv(text: string, timeZone: string): { rows: ImportRow[]; error: string | null } {
  const [header, ...lines] = parseCsv(text)
  if (!header) return { rows: [], error: 'The file is empty.' }

  const names = header.map((h) => h.trim().toLowerCase())
  const col = (key: string) => names.findIndex((n) => COLUMN_NAMES[key].includes(n))
  const index = { date: col('date'), time: col('time'), value: col('value'), type: col('type'), confidence: col('confidence'), note: col('note') }
  const missing = (['date', 'time', 'value', 'type'] as const).filter((k) => index[k] === -1)
  if (missing.length > 0) return { rows: [], error: `Missing column(s): ${missing.join(', ')}` }

  const rows = lines.map((cells, i): ImportRow => {
    const get = (k: keyof typeof index) => (index[k] === -1 ? '' : (cells[index[k]] ?? '').trim())
    const problems: string[] = []

    const date = get('date')
    const time = get('time')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) problems.push('Date must be YYYY-MM-DD')
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) problems.push('Time must be HH:MM (24-hour)')

    const check = checkReadingInput(get('value'))
    if (!check.ok) problems.push('Value is not a valid reading')

    const measurementType = parseType(get('type'))
    if (!measurementType) problems.push('Type must be before or after')

    const measuredAt = problems.length === 0 ? zonedDateTimeToIso(date, time, timeZone) : null
    if (measuredAt && new Date(measuredAt) > new Date()) problems.push('Date is in the future')

    return {
      line: i + 2,
      date,
      time,
      value: check.ok ? check.value : null,
      measurementType,
      note: get('note'),
      needsReview: get('confidence').toLowerCase() === 'review' || problems.length > 0,
      problems,
      measuredAt: problems.length === 0 ? measuredAt : null,
    }
  })

  return { rows, error: null }
}
