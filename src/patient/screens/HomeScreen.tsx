import type { Reading, ScheduleSlot } from '../types.ts'
import { formatLongDate, getLocalParts } from '../lib/time.ts'
import { findCompletedSlotIds, findNextSlot, slotLabel, sortSlots } from '../lib/schedule.ts'
import { BigButton } from '../components/BigButton.tsx'
import { Greeting } from '../components/Greeting.tsx'
import { TodayChecklist } from '../components/TodayChecklist.tsx'

type HomeScreenProps = {
  name: string
  now: Date
  slots: ScheduleSlot[]
  readings: Reading[]
  onRecord: () => void
  onViewHistory: () => void
}

// COMPOSITION: the home screen is built from smaller components.
// It doesn't store any data itself — everything arrives as props from App.
export function HomeScreen({ name, now, slots, readings, onRecord, onViewHistory }: HomeScreenProps) {
  // DERIVED DATA: calculated fresh on every render from the props.
  // We don't put these in state, because they can always be worked out.
  const local = getLocalParts(now)
  const completedIds = findCompletedSlotIds(slots, readings, local.dateKey)
  const nextSlot = findNextSlot(slots, completedIds, local.minutesSinceMidnight)

  return (
    <main className="screen">
      <header>
        <Greeting name={name} hour={local.hour} />
        <p className="today-date">{formatLongDate(now)}</p>
      </header>

      <BigButton icon="✚" onClick={onRecord}>
        Record blood sugar
      </BigButton>

      {/* CONDITIONAL RENDERING with the ternary operator: condition ? A : B */}
      <p className="next-reading">
        {nextSlot ? (
          <>
            Next reading: <strong>{slotLabel(nextSlot)}, {nextSlot.localTime}</strong>
          </>
        ) : (
          'No more readings planned for today.'
        )}
      </p>

      <TodayChecklist slots={sortSlots(slots)} completedIds={completedIds} />

      <BigButton variant="secondary" icon="📖" onClick={onViewHistory}>
        My readings
      </BigButton>
    </main>
  )
}
