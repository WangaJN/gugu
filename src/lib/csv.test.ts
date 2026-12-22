import { describe, expect, it } from 'vitest'
import { csvCell, parseCsv, toCsv } from './csv.ts'

describe('csvCell', () => {
  it('quotes text with commas, quotes or new lines', () => {
    expect(csvCell('plain')).toBe('plain')
    expect(csvCell('a, b')).toBe('"a, b"')
    expect(csvCell('say "hi"')).toBe('"say ""hi"""')
  })

  it('defuses text that a spreadsheet would run as a formula', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toMatch(/^"?'=/)
    expect(csvCell('+1')).toMatch(/^'/)
    expect(csvCell('@cmd')).toMatch(/^'/)
  })

  it('leaves real numbers alone', () => {
    expect(csvCell(-1.5)).toBe('-1.5')
    expect(csvCell(null)).toBe('')
  })
})

describe('parseCsv / toCsv round trip', () => {
  it('reads back what it wrote', () => {
    const text = toCsv(['date', 'note'], [['2013-06-20', 'after tea, felt "fine"'], ['2013-06-21', 'line\nbreak']])
    expect(parseCsv(text)).toEqual([
      ['date', 'note'],
      ['2013-06-20', 'after tea, felt "fine"'],
      ['2013-06-21', 'line\nbreak'],
    ])
  })
})
