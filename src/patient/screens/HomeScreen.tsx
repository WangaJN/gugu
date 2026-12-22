import { useTranslation } from 'react-i18next'
import type { Language, Patient, Reading, ScheduleSlot } from '../../types.ts'
import { getLocalParts } from '../../lib/time.ts'
import { findCompletedSlotIds, findNextSlot, slotKey, sortSlots } from '../../lib/schedule.ts'
import { BigButton } from '../../components/BigButton.tsx'
import { Greeting } from '../components/Greeting.tsx'
import { TodayChecklist } from '../components/TodayChecklist.tsx'
import { LanguageSwitch } from '../components/LanguageSwitch.tsx'
import { SyncStatus } from '../components/SyncStatus.tsx'
import { RemindersPrompt } from '../components/RemindersPrompt.tsx'
import { formatLongDate } from '../format.ts'

type HomeScreenProps = {
  patient: Patient
  now: Date
  slots: ScheduleSlot[]
  readings: Reading[]
  pendingCount: number
  failedCount: number
  lastSyncAt: string | null
  onRecord: () => void
  onViewHistory: () => void
  onLanguageChange: (language: Language) => void
}

// COMPOSITION: the home screen is built from smaller components and keeps
// no data of its own — everything arrives as props.
export function HomeScreen({
  patient,
  now,
  slots,
  readings,
  pendingCount,
  failedCount,
  lastSyncAt,
  onRecord,
  onViewHistory,
  onLanguageChange,
}: HomeScreenProps) {
  const { t } = useTranslation()

  // DERIVED DATA: worked out fresh on every render from the props.
  const local = getLocalParts(now, patient.timeZone)
  const enabledSlots = sortSlots(slots.filter((slot) => slot.enabled))
  const completedIds = findCompletedSlotIds(
    enabledSlots,
    readings,
    local.dateKey,
    patient.matchWindowMinutes,
    patient.timeZone,
  )
  const nextSlot = findNextSlot(enabledSlots, completedIds, local.minutesSinceMidnight, patient.matchWindowMinutes)

  return (
    <main className="screen">
      <LanguageSwitch onChange={onLanguageChange} />

      <header>
        <Greeting name={patient.firstName} hour={local.hour} />
        <p className="today-date">{formatLongDate(t, local)}</p>
      </header>

      <BigButton icon="✚" onClick={onRecord}>
        {t('home.record')}
      </BigButton>

      {/* CONDITIONAL RENDERING with the ternary operator: condition ? A : B */}
      <p className="next-reading">
        {nextSlot ? (
          <>
            {t('home.next')}{' '}
            <strong>{t('home.nextValue', { slot: t(slotKey(nextSlot)), time: nextSlot.localTime })}</strong>
          </>
        ) : (
          t('home.noMore')
        )}
      </p>

      <TodayChecklist slots={enabledSlots} completedIds={completedIds} />

      <BigButton variant="secondary" icon="📖" onClick={onViewHistory}>
        {t('home.history')}
      </BigButton>

      <RemindersPrompt />

      <SyncStatus
        pendingCount={pendingCount}
        failedCount={failedCount}
        lastSyncAt={lastSyncAt}
        timeZone={patient.timeZone}
      />
    </main>
  )
}
