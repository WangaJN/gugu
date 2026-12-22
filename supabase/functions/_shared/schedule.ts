// Time and schedule rules for the server.
// Mirrors src/lib/schedule.ts in the app (same matching rule), kept as a
// separate copy because Edge Functions are deployed on their own.

export type LocalParts = { date: string; hour: number; minutes: number }

export function localParts(date: Date, timeZone: string): LocalParts {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date)
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00'
  const hour = Number(get('hour'))
  return { date: `${get('year')}-${get('month')}-${get('day')}`, hour, minutes: hour * 60 + Number(get('minute')) }
}

// "13:30" or "13:30:00" -> 810
export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

// The UTC moment of "date at HH:MM" in a time zone.
// (Finds the zone's offset at that moment; correct for zones with DST too.)
export function zonedTimeToUtc(date: string, time: string, timeZone: string): Date {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  const guess = new Date(Date.UTC(y, mo - 1, d, h, mi))
  const seen = localParts(guess, timeZone)
  const seenUtc = Date.UTC(
    Number(seen.date.slice(0, 4)),
    Number(seen.date.slice(5, 7)) - 1,
    Number(seen.date.slice(8, 10)),
    seen.hour,
    seen.minutes % 60,
  )
  return new Date(guess.getTime() - (seenUtc - guess.getTime()))
}

// Quiet hours may wrap past midnight (22:00 -> 06:00).
export function inQuietHours(nowMinutes: number, start: string | null, end: string | null): boolean {
  if (!start || !end) return false
  const s = timeToMinutes(start)
  const e = timeToMinutes(end)
  if (s === e) return false
  return s < e ? nowMinutes >= s && nowMinutes < e : nowMinutes >= s || nowMinutes < e
}

export type Slot = { id: string; measurement_type: string; local_time: string }
export type ReadingLite = { id: string; measurement_type: string; measured_at: string }

// Each reading counts for the CLOSEST slot of the same type within the
// window (one reading never satisfies two slots). Returns slotId -> readingId.
export function matchReadingsToSlots(
  slots: Slot[],
  readings: ReadingLite[],
  date: string,
  timeZone: string,
  windowMinutes: number,
): Map<string, string> {
  const matched = new Map<string, string>()
  for (const reading of readings) {
    const local = localParts(new Date(reading.measured_at), timeZone)
    if (local.date !== date) continue
    let best: Slot | undefined
    let bestDistance = Infinity
    for (const slot of slots) {
      if (slot.measurement_type !== reading.measurement_type) continue
      const distance = Math.abs(timeToMinutes(slot.local_time) - local.minutes)
      if (distance <= windowMinutes && distance < bestDistance) {
        best = slot
        bestDistance = distance
      }
    }
    if (best && !matched.has(best.id)) matched.set(best.id, reading.id)
  }
  return matched
}
