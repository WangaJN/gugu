// TYPES describe the SHAPE of our data. They don't run — TypeScript uses
// them to check our code before it ever reaches Grandma's phone.

// A "union" type: the value must be exactly one of these strings.
export type MeasurementType = 'before' | 'after'
export type Meal = 'breakfast' | 'lunch' | 'dinner'

// One blood sugar reading, as Grandma records it.
// Note: no meal here on purpose — she only tells us before/after (decision D17).
export type Reading = {
  id: string // made on the phone, so a double-tap can't save it twice
  valueMmolL: number
  unit: 'mmol/L'
  measurementType: MeasurementType
  measuredAt: string // ISO 8601 timestamp, e.g. "2026-12-21T07:05:00+02:00"
  // Health records are never deleted. A wrong entry is marked "voided"
  // and stays in the history for the caregiver to see (decision D10).
  status: 'active' | 'voided'
}

// What the recording screen hands over when Grandma taps SAVE.
// `Pick` builds a new type from some of Reading's fields.
export type NewReading = Pick<Reading, 'id' | 'valueMmolL' | 'measurementType' | 'measuredAt'>

// One planned reading in the daily schedule, e.g. "before lunch at 13:00".
export type ScheduleSlot = {
  id: string
  meal: Meal
  measurementType: MeasurementType
  localTime: string // "HH:MM" in Grandma's time zone
}
