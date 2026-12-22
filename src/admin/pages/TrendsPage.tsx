import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Scatter,
  ZAxis,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAdminAuth } from '../auth.tsx'
import { useAsync } from '../useAsync.ts'
import { fetchOccurrences, fetchPatient, fetchReadings } from '../data.ts'
import { addDays, getLocalParts, zonedDateTimeToIso } from '../../lib/time.ts'
import { consistencyByDay, dailyAverages, monthlyAverages, summaryByType, weeklyAverages } from '../../lib/stats.ts'
import { formatReading } from '../../lib/readingInput.ts'
import { formatDateKey, formatDateTime } from '../format.ts'
import { useNow } from '../../hooks/useNow.ts'

// Chart colours: categorical slots 1 & 2 from the validated reference
// palette (colour-blind safe as a pair). Before/after ALSO differ by marker
// shape, and every number is in the tables, so colour is never the only cue.
const BEFORE = '#257de0'
const AFTER = '#f47230'
const GRID = '#e3e0d8'
const AXIS = { fontSize: 13, fill: '#4a4a4a' }

const RANGES = [7, 30, 90, 365] as const
type Grouping = 'day' | 'week' | 'month'

// Legend labels use the normal text colour; only the marker is coloured.
const legendText = (value: string) => <span style={{ color: 'var(--color-text)' }}>{value}</span>

export function TrendsPage() {
  const { patientId } = useAdminAuth()
  const patient = useAsync(() => fetchPatient(patientId!), [patientId])
  const tz = patient.data?.timeZone ?? 'Africa/Johannesburg'
  const today = getLocalParts(useNow(60_000), tz).dateKey

  const [from, setFrom] = useState(addDays(today, -30))
  const [to, setTo] = useState(today)
  const [grouping, setGrouping] = useState<Grouping>('day')

  const data = useAsync(async () => {
    const [readings, occurrences] = await Promise.all([
      fetchReadings(patientId!, zonedDateTimeToIso(from, '00:00', tz), zonedDateTimeToIso(addDays(to, 1), '00:00', tz)),
      fetchOccurrences(patientId!, from),
    ])
    return { readings: readings.filter((r) => r.status === 'active'), occurrences: occurrences.filter((o) => o.local_date <= to) }
  }, [patientId, from, to, tz])

  const derived = useMemo(() => {
    if (!data.data) return null
    const { readings, occurrences } = data.data
    const points = readings.map((r) => ({ x: new Date(r.measuredAt).getTime(), y: r.valueMmolL, type: r.measurementType, at: r.measuredAt }))
    const averages =
      grouping === 'day' ? dailyAverages(readings, tz) : grouping === 'week' ? weeklyAverages(readings, tz) : monthlyAverages(readings, tz)
    return {
      before: points.filter((p) => p.type === 'before'),
      after: points.filter((p) => p.type === 'after'),
      summary: summaryByType(readings),
      averages,
      consistency: consistencyByDay(occurrences),
      count: readings.length,
    }
  }, [data.data, grouping, tz])

  const p = patient.data
  const hasRange = p && (p.reviewRangeLow !== null || p.reviewRangeHigh !== null)

  return (
    <div className="page">
      <h1>Trends</h1>
      <p className="muted">
        All values in mmol/L. These charts describe the readings only — they are not a diagnosis.
      </p>

      {/* Filters: one row, above all charts. */}
      <div className="filters" role="group" aria-label="Date range">
        {RANGES.map((days) => (
          <button
            key={days}
            type="button"
            className={from === addDays(today, -days) && to === today ? 'btn btn--small is-selected' : 'btn btn--small btn--ghost'}
            aria-pressed={from === addDays(today, -days) && to === today}
            onClick={() => {
              setFrom(addDays(today, -days))
              setTo(today)
            }}
          >
            Last {days} days
          </button>
        ))}
        <label>
          From
          <input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label>
          To
          <input type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} />
        </label>
      </div>

      {data.error && <p className="form-error">Could not load: {data.error}</p>}
      {data.loading && <p className="admin-loading">Loading…</p>}

      {derived && (
        <>
          <section className="panel" aria-labelledby="sum-h">
            <h2 id="sum-h">Summary ({derived.count} {derived.count === 1 ? 'reading' : 'readings'})</h2>
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Readings</th>
                  <th scope="col">Average</th>
                  <th scope="col">Lowest</th>
                  <th scope="col">Highest</th>
                </tr>
              </thead>
              <tbody>
                {(['before', 'after'] as const).map((type) => {
                  const s = derived.summary[type]
                  const show = (v: number | null) => (v === null ? '—' : formatReading(v))
                  return (
                    <tr key={type}>
                      <th scope="row">
                        <span aria-hidden="true" style={{ color: type === 'before' ? BEFORE : AFTER }}>
                          {type === 'before' ? '●' : '▲'}
                        </span>{' '}
                        {type === 'before' ? 'Before meal' : 'After meal'}
                      </th>
                      <td className="num">{s.count}</td>
                      <td className="num">{show(s.average)}</td>
                      <td className="num">{show(s.min)}</td>
                      <td className="num">{show(s.max)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>

          <section className="panel" aria-labelledby="all-h">
            <h2 id="all-h">Every reading</h2>
            {hasRange && (
              <p className="muted">
                Shaded band: review range from {p.reviewRangeSource} ({p.reviewRangeLow ?? '…'}–{p.reviewRangeHigh ?? '…'} mmol/L).
              </p>
            )}
            <div className="chart" role="img" aria-label="Scatter chart of every reading over time, before and after meals. The same data is in the tables on this page.">
              <ResponsiveContainer width="100%" height={320}>
                <ScatterChart margin={{ top: 12, right: 16, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis
                    type="number"
                    dataKey="x"
                    domain={['dataMin', 'dataMax']}
                    tick={AXIS}
                    tickFormatter={(ms: number) => formatDateKey(getLocalParts(new Date(ms), tz).dateKey)}
                    name="Date"
                  />
                  <YAxis type="number" dataKey="y" tick={AXIS} width={48} unit="" label={{ value: 'mmol/L', angle: -90, position: 'insideLeft', fill: '#4a4a4a', fontSize: 13 }} />
                  {hasRange && (
                    <ReferenceArea y1={p.reviewRangeLow ?? undefined} y2={p.reviewRangeHigh ?? undefined} fill="#9a9a9a" fillOpacity={0.12} stroke="none" ifOverflow="extendDomain" />
                  )}
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    formatter={(value, name) => (name === 'y' || name === 'Value' ? [`${formatReading(Number(value))} mmol/L`, 'Value'] : [null, null])}
                    labelFormatter={() => ''}
                    content={({ active, payload }) => {
                      const point = active && payload?.[0]?.payload as { y: number; at: string; type: string } | undefined
                      if (!point) return null
                      return (
                        <div className="chart-tooltip">
                          <strong>{formatReading(point.y)} mmol/L</strong>
                          <div>{point.type === 'before' ? 'Before meal' : 'After meal'}</div>
                          <div>{formatDateTime(point.at, tz)}</div>
                        </div>
                      )
                    }}
                  />
                  <Legend formatter={legendText} />
                  <ZAxis range={[100, 100]} />
                  <Scatter name="Before meal" data={derived.before} fill={BEFORE} shape="circle" />
                  <Scatter name="After meal" data={derived.after} fill={AFTER} shape="triangle" />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="panel" aria-labelledby="avg-h">
            <div className="page-header">
              <h2 id="avg-h">Averages by {grouping}</h2>
              <div className="row" role="group" aria-label="Group by">
                {(['day', 'week', 'month'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    className={grouping === g ? 'btn btn--small is-selected' : 'btn btn--small btn--ghost'}
                    aria-pressed={grouping === g}
                    onClick={() => setGrouping(g)}
                  >
                    {g === 'day' ? 'Daily' : g === 'week' ? 'Weekly' : 'Monthly'}
                  </button>
                ))}
              </div>
            </div>
            <div className="chart" role="img" aria-label="Line chart of average before-meal and after-meal readings per period. The table below has the same numbers.">
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={derived.averages} margin={{ top: 12, right: 16, bottom: 8, left: 0 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="period" tick={AXIS} tickFormatter={(k: string) => (k.length === 7 ? k : formatDateKey(k))} />
                  <YAxis tick={AXIS} width={48} label={{ value: 'mmol/L', angle: -90, position: 'insideLeft', fill: '#4a4a4a', fontSize: 13 }} />
                  <Tooltip formatter={(v) => (v === null || v === undefined ? '—' : `${formatReading(Number(v))} mmol/L`)} />
                  <Legend formatter={legendText} />
                  <Line name="Before meal (avg)" dataKey="before" stroke={BEFORE} strokeWidth={2} dot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
                  <Line name="After meal (avg)" dataKey="after" stroke={AFTER} strokeWidth={2} strokeDasharray="6 3" dot={{ r: 4 }} connectNulls={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details>
              <summary>Show as a table</summary>
              <table className="table">
                <thead>
                  <tr>
                    <th scope="col">Period</th>
                    <th scope="col">Before meal avg</th>
                    <th scope="col">After meal avg</th>
                    <th scope="col">Readings</th>
                  </tr>
                </thead>
                <tbody>
                  {derived.averages.map((row) => (
                    <tr key={row.period}>
                      <td>{row.period.length === 7 ? row.period : formatDateKey(row.period)}</td>
                      <td className="num">{row.before === null ? '—' : formatReading(row.before)}</td>
                      <td className="num">{row.after === null ? '—' : formatReading(row.after)}</td>
                      <td className="num">{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </section>

          <section className="panel" aria-labelledby="cons-h">
            <h2 id="cons-h">Recording consistency</h2>
            <p className="muted">Share of scheduled readings that were recorded each day (from the reminder system).</p>
            {derived.consistency.length === 0 ? (
              <p>No schedule history yet for this period.</p>
            ) : (
              <>
                <div className="chart" role="img" aria-label="Bar chart of the percentage of scheduled readings recorded per day. The table below has the same numbers.">
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={derived.consistency} margin={{ top: 12, right: 16, bottom: 8, left: 0 }}>
                      <CartesianGrid stroke={GRID} vertical={false} />
                      <XAxis dataKey="date" tick={AXIS} tickFormatter={formatDateKey} />
                      <YAxis domain={[0, 100]} tick={AXIS} width={48} unit="%" />
                      <Tooltip
                        formatter={(_v, _n, item) => {
                          const d = item.payload as { recorded: number; scheduled: number; missed: number; percent: number }
                          return [`${d.percent}% (${d.recorded} of ${d.scheduled}; ${d.missed} missed)`, 'Recorded']
                        }}
                        labelFormatter={(k) => formatDateKey(String(k))}
                      />
                      <Bar dataKey="percent" name="Recorded" fill={BEFORE} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <details>
                  <summary>Show as a table</summary>
                  <table className="table">
                    <thead>
                      <tr>
                        <th scope="col">Date</th>
                        <th scope="col">Scheduled</th>
                        <th scope="col">Recorded</th>
                        <th scope="col">Missed</th>
                        <th scope="col">%</th>
                      </tr>
                    </thead>
                    <tbody>
                      {derived.consistency.map((d) => (
                        <tr key={d.date}>
                          <td>{formatDateKey(d.date)}</td>
                          <td className="num">{d.scheduled}</td>
                          <td className="num">{d.recorded}</td>
                          <td className="num">{d.missed}</td>
                          <td className="num">{d.percent}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              </>
            )}
          </section>
        </>
      )}
    </div>
  )
}
