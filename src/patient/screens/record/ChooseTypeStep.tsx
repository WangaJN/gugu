import { useTranslation } from 'react-i18next'
import type { MeasurementType } from '../../../types.ts'
import { BigButton } from '../../../components/BigButton.tsx'
import { ScreenHeading } from '../../../components/ScreenHeading.tsx'

type ChooseTypeStepProps = {
  onChoose: (type: MeasurementType) => void
  onCancel: () => void
}

// Step 1: BEFORE MEAL or AFTER MEAL.
export function ChooseTypeStep({ onChoose, onCancel }: ChooseTypeStepProps) {
  const { t } = useTranslation()
  return (
    <main className="screen">
      <ScreenHeading>{t('record.chooseTitle')}</ScreenHeading>

      <BigButton variant="before" icon="🍽️" onClick={() => onChoose('before')}>
        {t('measurement.before')}
      </BigButton>

      <BigButton variant="after" icon="☕" onClick={() => onChoose('after')}>
        {t('measurement.after')}
      </BigButton>

      <BigButton variant="secondary" icon="←" onClick={onCancel}>
        {t('common.goBack')}
      </BigButton>
    </main>
  )
}
