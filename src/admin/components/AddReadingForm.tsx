import { useState } from 'react'
import type { FormEvent } from 'react'
import type { MealType, MeasurementType, Patient } from '../../types.ts'
import { addReadings } from '../data.ts'
import { checkReadingInput } from '../../lib/readingInput.ts'
import { getLocalParts, zonedDateTimeToIso } from '../../lib/time.ts'
import { errorMessage } from '../../lib/supabase.ts'
import { useNow } from '../../hooks/useNow.ts'

type AddReadingFormProps = {
  patient: Patient
  onAdded: () => void
}

// The owner adds a reading on Grandma's behalf (source = "caregiver").
export function AddReadingForm({ patient, onAdded }: AddReadingFormProps) {
  const now = useNow(60_000)
  const nowParts = getLocalParts(now, patient.timeZone)
  const [date, setDate] = useState(nowParts.dateKey)
  const [time, setTime] = useState(nowParts.timeText)
  const [value, setValue] = useState('')
  const [type, setType] = useState<MeasurementType>('before')
  const [meal, setMeal] = useState<MealType | ''>('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const check = checkReadingInput(value)
    if (!check.ok) {
      setError('Enter a reading like 7.6')
      return
    }
    const measuredAt = zonedDateTimeToIso(date, time, patient.timeZone)
    if (new Date(measuredAt) > new Date()) {
      setError('The date and time can’t be in the future.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      await addReadings([
        {
          patientId: patient.id,
          valueMmolL: check.value,
          measurementType: type,
          mealType: meal || null,
          measuredAt,
          notes: notes.trim() || null,
          source: 'caregiver',
        },
      ])
      onAdded()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="panel form form--inline" onSubmit={handleSubmit} aria-label="Add a reading">
      <label>
        Date
        <input type="date" required value={date} max={nowParts.dateKey} onChange={(e) => setDate(e.target.value)} />
      </label>
      <label>
        Time
        <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} />
      </label>
      <label>
        Value (mmol/L)
        <input inputMode="decimal" required value={value} onChange={(e) => setValue(e.target.value)} placeholder="7.6" />
      </label>
      <label>
        Type
        <select value={type} onChange={(e) => setType(e.target.value as MeasurementType)}>
          <option value="before">Before meal</option>
          <option value="after">After meal</option>
        </select>
      </label>
      <label>
        Meal (optional)
        <select value={meal} onChange={(e) => setMeal(e.target.value as MealType | '')}>
          <option value="">Not recorded</option>
          <option value="breakfast">Breakfast</option>
          <option value="lunch">Lunch</option>
          <option value="dinner">Dinner</option>
          <option value="other">Other</option>
        </select>
      </label>
      <label>
        Note (optional)
        <input maxLength={500} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn" disabled={busy}>
        {busy ? 'Saving…' : 'Save reading'}
      </button>
    </form>
  )
}
