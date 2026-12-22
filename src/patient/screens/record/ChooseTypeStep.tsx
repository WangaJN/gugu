import type { MeasurementType } from '../../types.ts'
import { BigButton } from '../../components/BigButton.tsx'
import { ScreenHeading } from '../../components/ScreenHeading.tsx'

type ChooseTypeStepProps = {
  onChoose: (type: MeasurementType) => void
  onCancel: () => void
}

// Step 1: BEFORE MEAL or AFTER MEAL.
export function ChooseTypeStep({ onChoose, onCancel }: ChooseTypeStepProps) {
  return (
    <main className="screen">
      <ScreenHeading>Is this before or after a meal?</ScreenHeading>

      <BigButton variant="before" icon="🍽️" onClick={() => onChoose('before')}>
        Before meal
      </BigButton>

      <BigButton variant="after" icon="☕" onClick={() => onChoose('after')}>
        After meal
      </BigButton>

      <BigButton variant="secondary" icon="←" onClick={onCancel}>
        Go back
      </BigButton>
    </main>
  )
}
