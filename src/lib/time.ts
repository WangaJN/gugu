// Time helpers. All "what time is it for Grandma?" questions go through
// here, so the time zone is handled in ONE place.

export const DEFAULT_TIME_ZONE = 'Africa/Johannesburg'

export type LocalParts = {
  dateKey: string // "YYYY-MM-DD" — handy for "is this the same day?" comparisons
  year: number
  month: number // 1–12
  day: number // 1–31
  weekday: number // 0 = Sunday … 6 = Saturday
  hour: number // 0–23
  minute: number
  minutesSinceMidnight: number // e.g. 13:30 -> 810
  timeText: string // "13:30"
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

// Break a moment in time into the date and time on Grandma's clock,
// regardless of the time zone of the device running this code.
export function getLocalParts(date: Date, timeZone = DEFAULT_TIME_ZONE): LocalParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)

  // Small helper (an "arrow function") to pick one part out of the list.
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '0'

  const year = Number(get('year'))
  const month = Number(get('month'))
  const day = Number(get('day'))
  const hour = Number(get('hour'))
  const minute = Number(get('minute'))
  const pad = (n: number) => String(n).padStart(2, '0')

  return {
    dateKey: `${year}-${pad(month)}-${pad(day)}`,
    year,
    month,
    day,
    weekday: WEEKDAYS.indexOf(get('weekday')),
    hour,
    minute,
    minutesSinceMidnight: hour * 60 + minute,
    timeText: `${pad(hour)}:${pad(minute)}`,
  }
}

// "13:30" -> 810
export function timeToMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number)
  return hours * 60 + minutes
}

// The moment (UTC) that is "dateKey at HH:MM" on the clock in `timeZone`.
// Works out the zone's offset at that moment, so it's right even for
// zones with daylight saving (South Africa has none, but correct is correct).
export function zonedDateTimeToIso(dateKey: string, hhmm: string, timeZone = DEFAULT_TIME_ZONE): string {
  const [y, mo, d] = dateKey.split('-').map(Number)
  const [h, mi] = hhmm.split(':').map(Number)
  const guess = Date.UTC(y, mo - 1, d, h, mi)
  const seen = getLocalParts(new Date(guess), timeZone)
  const seenAsUtc = Date.UTC(seen.year, seen.month - 1, seen.day, seen.hour, seen.minute)
  return new Date(guess - (seenAsUtc - guess)).toISOString()
}

// Add whole days to a "YYYY-MM-DD" key (calendar maths, no time zones).
export function addDays(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d + days))
  return date.toISOString().slice(0, 10)
}
