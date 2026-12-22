import type { MeasurementType } from '../../types.ts'
import { formatReading, isUnusualReading } from '../../lib/readingInput.ts'
import { measurementLabel } from '../../lib/labels.ts'
import { BigButton } from '../../components/BigButton.tsx'
import { ScreenHeading } from '../../components/ScreenHeading.tsx'

type ConfirmStepProps = {
  measurementType: MeasurementType
  value: number
  onSave: () => void
  onBack: () => void
}

// Step 3: show what will be saved and ask her to confirm.
export function ConfirmStep({ measurementType, value, onSave, onBack }: ConfirmStepProps) {
  return (
    <main className="screen">
      <ScreenHeading>Please check</ScreenHeading>

      <p className="confirm-text">
        Your reading is <strong className="confirm-text__value">{formatReading(value)} mmol/L</strong>
      </p>
      <p className="step-context">{measurementLabel(measurementType)}</p>

      {/* Typo guard: a gentle double-check, not a warning about her health. */}
      {isUnusualReading(value) && (
        <p className="notice">This number is not common. Please check it on your meter.</p>
      )}

      <BigButton icon="✓" onClick={onSave}>
        Save reading
      </BigButton>
      <BigButton variant="secondary" icon="←" onClick={onBack}>
        Go back
      </BigButton>
    </main>
  )
}
