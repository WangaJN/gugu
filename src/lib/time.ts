// Time helpers. All "what time is it for Grandma?" questions go through
// here, so the time zone is handled in ONE place.

export const PATIENT_TIME_ZONE = 'Africa/Johannesburg'

export type LocalParts = {
  dateKey: string // "YYYY-MM-DD" — handy for "is this today?" comparisons
  hour: number // 0–23
  minutesSinceMidnight: number // e.g. 13:30 -> 810
}

// Break a moment in time into the date and time Grandma sees on her clock,
// regardless of the time zone of the device running this code.
export function getLocalParts(date: Date, timeZone = PATIENT_TIME_ZONE): LocalParts {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  // Small helper (an "arrow function") to pick one part out of the list.
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '00'

  const hour = Number(get('hour'))
  const minute = Number(get('minute'))

  return {
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
    hour,
    minutesSinceMidnight: hour * 60 + minute,
  }
}

// "13:30" -> 810
export function timeToMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number)
  return hours * 60 + minutes
}

// "Monday, 21 December" (English for now; translated in M5)
export function formatLongDate(date: Date, timeZone = PATIENT_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-ZA', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone,
  }).format(date)
}
