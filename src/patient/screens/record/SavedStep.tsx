import { useTranslation } from 'react-i18next'
import type { MeasurementType } from '../../../types.ts'
import { formatReading } from '../../../lib/readingInput.ts'
import { BigButton } from '../../../components/BigButton.tsx'
import { ScreenHeading } from '../../../components/ScreenHeading.tsx'

type SavedStepProps = {
  measurementType: MeasurementType
  value: number
  offline: boolean
  onHome: () => void
  onMistake: () => void
}

// Step 4: reassure her it's saved.
export function SavedStep({ measurementType, value, offline, onHome, onMistake }: SavedStepProps) {
  const { t } = useTranslation()
  return (
    <main className="screen">
      <ScreenHeading>
        <span aria-hidden="true">✓ </span>
        {t('record.savedTitle')}
      </ScreenHeading>

      <p className="confirm-text">
        <strong className="confirm-text__value">{formatReading(value)} mmol/L</strong>
      </p>
      <p className="step-context">{t(`measurement.${measurementType}`)}</p>
      {offline && <p className="notice">{t('record.savedOffline')}</p>}

      <BigButton icon="🏠" onClick={onHome}>
        {t('record.home')}
      </BigButton>

      {/* Kept apart from HOME so it isn't tapped by accident. */}
      <div className="spacer" />
      <BigButton variant="secondary" onClick={onMistake}>
        {t('record.mistake')}
      </BigButton>
    </main>
  )
}
