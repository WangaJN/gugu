import { useTranslation } from 'react-i18next'
import type { Reading } from '../../types.ts'
import { groupReadingsByDay } from '../../lib/history.ts'
import { getLocalParts } from '../../lib/time.ts'
import { formatReading } from '../../lib/readingInput.ts'
import { BigButton } from '../../components/BigButton.tsx'
import { ScreenHeading } from '../../components/ScreenHeading.tsx'
import { formatLongDate } from '../format.ts'

type HistoryScreenProps = {
  readings: Reading[]
  now: Date
  timeZone: string
  onBack: () => void
}

// A plain list grouped by day — no charts, no judgement of the numbers.
export function HistoryScreen({ readings, now, timeZone, onBack }: HistoryScreenProps) {
  const { t } = useTranslation()
  // Grandma doesn't see readings she removed ("I made a mistake").
  const groups = groupReadingsByDay(readings.filter((r) => r.status === 'active'), now, timeZone)

  return (
    <main className="screen">
      <ScreenHeading>{t('history.title')}</ScreenHeading>
      <BigButton variant="secondary" icon="←" onClick={onBack}>
        {t('common.goBack')}
      </BigButton>

      {groups.length === 0 && <p className="next-reading">{t('history.empty')}</p>}

      {groups.map((group) => (
        <section key={group.dateKey} className="card" aria-labelledby={`day-${group.dateKey}`}>
          <h2 id={`day-${group.dateKey}`} className="card__title">
            {group.kind === 'today'
              ? t('dates.today')
              : group.kind === 'yesterday'
                ? t('dates.yesterday')
                : formatLongDate(t, group.parts)}
          </h2>
          <ul className="history-list">
            {group.readings.map((reading) => (
              <li key={reading.id} className="history-list__item">
                <span className="history-list__time">{getLocalParts(new Date(reading.measuredAt), timeZone).timeText}</span>
                <span className="history-list__value">{formatReading(reading.valueMmolL)} mmol/L</span>
                <span className="history-list__type">{t(`measurement.${reading.measurementType}`)}</span>
                {reading.syncState === 'pending' && (
                  <span className="history-list__pending">
                    <span aria-hidden="true">⏳ </span>
                    {t('history.notSent')}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  )
}
