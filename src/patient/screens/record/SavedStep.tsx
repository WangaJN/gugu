import type { MeasurementType } from '../../types.ts'
import { formatReading } from '../../lib/readingInput.ts'
import { measurementLabel } from '../../lib/labels.ts'
import { BigButton } from '../../components/BigButton.tsx'
import { ScreenHeading } from '../../components/ScreenHeading.tsx'

type SavedStepProps = {
  measurementType: MeasurementType
  value: number
  onHome: () => void
  onMistake: () => void
}

// Step 4: reassure her it's saved.
export function SavedStep({ measurementType, value, onHome, onMistake }: SavedStepProps) {
  return (
    <main className="screen">
      <ScreenHeading>
        <span aria-hidden="true">✓ </span>Your reading has been saved
      </ScreenHeading>

      <p className="confirm-text">
        <strong className="confirm-text__value">{formatReading(value)} mmol/L</strong>
      </p>
      <p className="step-context">{measurementLabel(measurementType)}</p>

      <BigButton icon="🏠" onClick={onHome}>
        Home
      </BigButton>

      {/* Kept apart from HOME so it isn't tapped by accident. */}
      <div className="spacer" />
      <BigButton variant="secondary" onClick={onMistake}>
        I made a mistake
      </BigButton>
    </main>
  )
}
