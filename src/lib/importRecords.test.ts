import { describe, expect, it } from 'vitest'
import { parseImportCsv } from './importRecords.ts'

const TZ = 'Africa/Johannesburg'
const HEADER = 'date,time,value,measurement_type,confidence,note\n'

describe('parseImportCsv', () => {
  it('reads good rows and converts local time correctly', () => {
    const { rows, error } = parseImportCsv(HEADER + '2013-06-20,07:00,7.6,before,,\n', TZ)
    expect(error).toBeNull()
    expect(rows[0]).toMatchObject({ line: 2, value: 7.6, measurementType: 'before', needsReview: false, problems: [] })
    expect(rows[0].measuredAt).toBe('2013-06-20T05:00:00.000Z')
  })

  it('keeps REVIEW rows but marks them for checking', () => {
    const { rows } = parseImportCsv(HEADER + '2013-06-21,16:00,14.5,after,REVIEW,written 14:5\n', TZ)
    expect(rows[0]).toMatchObject({ needsReview: true, problems: [], note: 'written 14:5' })
  })

  it('reports each problem instead of guessing', () => {
    const { rows } = parseImportCsv(HEADER + '21/06/2013,4pm,abc,maybe,,\n', TZ)
    expect(rows[0].problems).toHaveLength(4)
    expect(rows[0].measuredAt).toBeNull()
  })

  it('accepts a comma decimal when quoted', () => {
    const { rows } = parseImportCsv(HEADER + '2013-06-22,07:15,"6,1",before,,\n', TZ)
    expect(rows[0].value).toBe(6.1)
  })

  it('refuses dates in the future', () => {
    const { rows } = parseImportCsv(HEADER + '2999-01-01,07:00,7,before,,\n', TZ)
    expect(rows[0].problems).toContain('Date is in the future')
  })

  it('explains a missing column', () => {
    expect(parseImportCsv('date,time,value\n', TZ).error).toMatch(/Missing column/)
    expect(parseImportCsv('', TZ).error).toMatch(/empty/)
  })
})
