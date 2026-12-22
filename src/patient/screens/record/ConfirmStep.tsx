import { useTranslation } from 'react-i18next'
import type { MeasurementType } from '../../../types.ts'
import { formatReading, isUnusualReading } from '../../../lib/readingInput.ts'
import type { TypoGuard } from '../../../lib/readingInput.ts'
import { BigButton } from '../../../components/BigButton.tsx'
import { ScreenHeading } from '../../../components/ScreenHeading.tsx'

type ConfirmStepProps = {
  measurementType: MeasurementType
  value: number
  typoGuard: TypoGuard
  onSave: () => void
  onBack: () => void
}

// Step 3: show what will be saved and ask her to confirm.
export function ConfirmStep({ measurementType, value, typoGuard, onSave, onBack }: ConfirmStepProps) {
  const { t } = useTranslation()
  return (
    <main className="screen">
      <ScreenHeading>{t('record.checkTitle')}</ScreenHeading>

      <p className="confirm-text">
        {t('record.yourReadingIs')} <strong className="confirm-text__value">{formatReading(value)} mmol/L</strong>
      </p>
      <p className="step-context">{t(`measurement.${measurementType}`)}</p>

      {/* Typo guard: a gentle double-check, not a warning about her health. */}
      {isUnusualReading(value, typoGuard) && <p className="notice">{t('record.unusual')}</p>}

      <BigButton icon="✓" onClick={onSave}>
        {t('record.save')}
      </BigButton>
      <BigButton variant="secondary" icon="←" onClick={onBack}>
        {t('common.goBack')}
      </BigButton>
    </main>
  )
}
