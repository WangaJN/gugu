// TYPES describe the SHAPE of our data. They don't run — TypeScript uses
// them to check our code before it ever reaches Grandma's phone.

export type MeasurementType = 'before' | 'after'
export type Meal = 'breakfast' | 'lunch' | 'dinner'
export type MealType = Meal | 'other'
export type Language = 'en' | 've'
export type ReadingSource = 'app' | 'caregiver' | 'historical_import'
export type ReadingStatus = 'active' | 'voided'
export type MemberRole = 'owner' | 'caregiver' | 'patient'

// One blood sugar reading, as the app uses it.
// (The database uses snake_case names; src/data/mappers.ts converts.)
export type Reading = {
  id: string // made on the phone, so a repeat send can't duplicate it
  valueMmolL: number
  unit: 'mmol/L'
  measurementType: MeasurementType
  measuredAt: string // ISO 8601 timestamp
  // Health records are never deleted. A wrong entry is marked "voided".
  status: ReadingStatus
  source: ReadingSource
  mealType: MealType | null // Grandma isn't asked; caregivers may set it
  notes: string | null
  version: number
  receivedAt: string | null // when the server got it (null = not yet)
  createdBy: string | null
  // App-only: is this reading safely on the server yet?
  syncState: 'synced' | 'pending'
}

// What the recording screen hands over when Grandma taps SAVE.
// `Pick` builds a new type from some of Reading's fields.
export type NewReading = Pick<Reading, 'id' | 'valueMmolL' | 'measurementType' | 'measuredAt'>

// One planned reading in the daily schedule, e.g. "before lunch at 13:00".
export type ScheduleSlot = {
  id: string
  meal: Meal
  measurementType: MeasurementType
  localTime: string // "HH:MM" in the patient's time zone
  enabled: boolean
}

export type Patient = {
  id: string
  firstName: string
  preferredLanguage: Language
  timeZone: string
  matchWindowMinutes: number
  typoGuardMin: number
  typoGuardMax: number
  reviewRangeLow: number | null
  reviewRangeHigh: number | null
  reviewRangeSource: string | null
}
