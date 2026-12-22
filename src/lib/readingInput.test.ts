import { describe, expect, it } from 'vitest'
import type { KeypadKey } from './readingInput.ts'
import { applyKey, checkReadingInput, formatReading, isUnusualReading } from './readingInput.ts'

// Helper: press several keys in a row, starting from an empty display.
function press(...keys: KeypadKey[]): string {
  return keys.reduce((text, key) => applyKey(text, key), '')
}

describe('applyKey (keypad typing rules)', () => {
  it('types a normal reading', () => {
    expect(press('7', '.', '6')).toBe('7.6')
    expect(press('1', '3', '.', '6')).toBe('13.6')
  })

  it('allows only one decimal point', () => {
    expect(press('7', '.', '.', '6')).toBe('7.6')
  })

  it('allows only one digit after the decimal point', () => {
    expect(press('7', '.', '6', '5')).toBe('7.6')
  })

  it('allows at most two digits before the decimal point', () => {
    expect(press('1', '2', '3')).toBe('12')
  })

  it('adds a leading zero when the decimal point comes first', () => {
    expect(press('.', '5')).toBe('0.5')
  })

  it('replaces a lone leading zero', () => {
    expect(press('0', '7')).toBe('7')
  })

  it('deletes the last character, and does nothing when empty', () => {
    expect(press('7', '.', '6', 'backspace')).toBe('7.')
    expect(press('backspace')).toBe('')
  })
})

describe('checkReadingInput (is this a number we can save?)', () => {
  it('accepts normal readings', () => {
    expect(checkReadingInput('7.6')).toEqual({ ok: true, value: 7.6 })
    expect(checkReadingInput('13')).toEqual({ ok: true, value: 13 })
  })

  it('accepts a trailing decimal point', () => {
    expect(checkReadingInput('7.')).toEqual({ ok: true, value: 7 })
  })

  it('accepts a comma as the decimal mark, like the 2013 paper log', () => {
    expect(checkReadingInput('6,1')).toEqual({ ok: true, value: 6.1 })
  })

  it('explains why a value cannot be saved', () => {
    expect(checkReadingInput('')).toEqual({ ok: false, reason: 'empty' })
    expect(checkReadingInput('abc')).toEqual({ ok: false, reason: 'invalid' })
    expect(checkReadingInput('0')).toEqual({ ok: false, reason: 'zero' })
    expect(checkReadingInput('0.0')).toEqual({ ok: false, reason: 'zero' })
  })
})

describe('isUnusualReading (typo guard — asks to double-check, never blocks)', () => {
  it('does not question typical meter values', () => {
    expect(isUnusualReading(7.6)).toBe(false)
    expect(isUnusualReading(1.1)).toBe(false)
    expect(isUnusualReading(33.3)).toBe(false)
  })

  it('asks to double-check values a meter rarely shows', () => {
    expect(isUnusualReading(76)).toBe(true)
    expect(isUnusualReading(0.5)).toBe(true)
  })
})

describe('formatReading', () => {
  it('always shows one decimal place', () => {
    expect(formatReading(7)).toBe('7.0')
    expect(formatReading(13.6)).toBe('13.6')
  })
})
