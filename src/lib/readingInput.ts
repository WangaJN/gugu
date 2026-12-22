// Rules for typing a reading on the keypad and checking it.
// No React here: plain functions that take a value and return a value,
// which makes them easy to test (see readingInput.test.ts).

type Digit = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
export type KeypadKey = Digit | '.' | 'backspace'

// Readings look like "7.6" or "13.6": up to 2 digits, then 1 decimal.
const MAX_WHOLE_DIGITS = 2
const MAX_DECIMAL_DIGITS = 1

// Given what's typed so far and the key pressed, return the new text.
// Keys that would make an impossible number are simply ignored.
export function applyKey(current: string, key: KeypadKey): string {
  if (key === 'backspace') {
    return current.slice(0, -1) // everything except the last character
  }

  if (key === '.') {
    if (current.includes('.')) return current // only one decimal point
    return current === '' ? '0.' : `${current}.`
  }

  // From here on, `key` is a digit.
  const [whole, decimals] = current.split('.')

  if (decimals !== undefined) {
    return decimals.length >= MAX_DECIMAL_DIGITS ? current : current + key
  }
  if (whole === '0') {
    return key // "0" then "7" becomes "7", not "07"
  }
  return whole.length >= MAX_WHOLE_DIGITS ? current : current + key
}

// A "discriminated union": either ok with a value, or not ok with a reason.
// TypeScript forces us to check `ok` before we can use `value`.
export type ReadingCheck =
  | { ok: true; value: number }
  | { ok: false; reason: 'empty' | 'invalid' | 'zero' }

// Turn typed text into a number we can save — or explain why we can't.
// Accepts a comma as the decimal mark too ("6,1"), as in the 2013 paper log.
export function checkReadingInput(input: string): ReadingCheck {
  const text = input.trim().replace(',', '.')

  if (text === '') return { ok: false, reason: 'empty' }
  if (!/^\d{1,2}(\.\d?)?$/.test(text)) return { ok: false, reason: 'invalid' }

  const value = Number(text)
  if (value === 0) return { ok: false, reason: 'zero' }

  return { ok: true, value: Math.round(value * 10) / 10 }
}

// TYPO GUARD — not a medical range.
// Many home meters only display roughly 1.1–33.3 mmol/L (showing "LO" or
// "HI" outside it), so a number outside this is more likely a typing slip.
// It only asks Grandma to double-check on the confirm screen; it never
// blocks saving and never says the reading is good or bad.
// Caregivers can adjust it (patients.typo_guard_min / typo_guard_max).
export type TypoGuard = { min: number; max: number }
export const DEFAULT_TYPO_GUARD: TypoGuard = { min: 1.1, max: 33.3 }

export function isUnusualReading(value: number, guard: TypoGuard = DEFAULT_TYPO_GUARD): boolean {
  return value < guard.min || value > guard.max
}

// 7.6 -> "7.6", 7 -> "7.0" (always one decimal, like her meter)
export function formatReading(value: number): string {
  return value.toFixed(1)
}
