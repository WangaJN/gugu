import { useTranslation } from 'react-i18next'
import type { ScheduleSlot } from '../../types.ts'
import { slotKey } from '../../lib/schedule.ts'

type TodayChecklistProps = {
  slots: ScheduleSlot[] // already sorted by time
  completedIds: Set<string>
}

// Today's planned readings with a tick or an empty circle.
// Done/not-done is shown by a symbol AND a word, never by colour alone.
export function TodayChecklist({ slots, completedIds }: TodayChecklistProps) {
  const { t } = useTranslation()
  if (slots.length === 0) return null

  return (
    <section className="card" aria-labelledby="today-heading">
      <h2 id="today-heading" className="card__title">
        {t('home.todayTitle')}
      </h2>
      <ul className="checklist">
        {/* `key` lets React tell the items apart when the list changes. */}
        {slots.map((slot) => {
          const isDone = completedIds.has(slot.id)
          return (
            <li key={slot.id} className={isDone ? 'checklist__item is-done' : 'checklist__item'}>
              <span className="checklist__mark" aria-hidden="true">
                {isDone ? '✓' : '○'}
              </span>
              <span className="checklist__label">{t(slotKey(slot))}</span>
              <span className="checklist__status">{isDone ? t('home.done') : t('home.notYet')}</span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
