import type { ScheduleSlot } from '../types.ts'
import { slotLabel } from '../lib/schedule.ts'

type TodayChecklistProps = {
  slots: ScheduleSlot[] // already sorted by time
  completedIds: Set<string>
}

// Shows today's planned readings with a tick or an empty circle.
// Done/not-done is shown by a symbol AND a word, never by colour alone.
export function TodayChecklist({ slots, completedIds }: TodayChecklistProps) {
  return (
    <section className="card" aria-labelledby="today-heading">
      <h2 id="today-heading" className="card__title">
        Today
      </h2>

      <ul className="checklist">
        {/* .map() turns each slot into one <li>. The `key` tells React which
            item is which, so it can update the list correctly when it changes.
            Keys must be unique and stable — the slot id is perfect. */}
        {slots.map((slot) => {
          const isDone = completedIds.has(slot.id)
          return (
            <li key={slot.id} className={isDone ? 'checklist__item is-done' : 'checklist__item'}>
              <span className="checklist__mark" aria-hidden="true">
                {isDone ? '✓' : '○'}
              </span>
              <span className="checklist__label">{slotLabel(slot)}</span>
              <span className="checklist__status">{isDone ? 'Done' : 'Not yet'}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
