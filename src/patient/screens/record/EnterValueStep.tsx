import { useState } from 'react'
import type { MeasurementType } from '../../types.ts'
import type { KeypadKey, ReadingCheck } from '../../lib/readingInput.ts'
import { applyKey, checkReadingInput } from '../../lib/readingInput.ts'
import { measurementLabel } from '../../lib/labels.ts'
import { BigButton } from '../../components/BigButton.tsx'
import { Keypad } from '../../components/Keypad.tsx'
import { ScreenHeading } from '../../components/ScreenHeading.tsx'

type EnterValueStepProps = {
  measurementType: MeasurementType
  input: string // the text typed so far — owned by RecordScreen
  onInputChange: (input: string) => void
  notice: string | null // e.g. "The wrong reading was removed."
  onNext: (value: number) => void
  onBack: () => void
}

// Friendly words for each reason a number can't be used yet.
const PROBLEM_MESSAGES: Record<Extract<ReadingCheck, { ok: false }>['reason'], string> = {
  empty: 'Please type your reading first.',
  invalid: 'Please check the number and try again.',
  zero: 'The reading cannot be 0. Please check your meter.',
}

// Step 2: type the number on a big keypad.
// This is a CONTROLLED input: the number shown always comes from props,
// and every key press asks the parent to change it.
export function EnterValueStep({
  measurementType,
  input,
  onInputChange,
  notice,
  onNext,
  onBack,
}: EnterValueStepProps) {
  // Only this step needs to know about the error message, so it lives here.
  const [problem, setProblem] = useState<string | null>(null)

  function handleKey(key: KeypadKey) {
    setProblem(null) // she's correcting it — clear the old message
    onInputChange(applyKey(input, key))
  }

  function handleNext() {
    const check = checkReadingInput(input)
    if (check.ok) {
      onNext(check.value)
    } else {
      setProblem(PROBLEM_MESSAGES[check.reason])
    }
  }

  return (
    <main className="screen">
      <ScreenHeading>Type your reading</ScreenHeading>
      <p className="step-context">{measurementLabel(measurementType)}</p>

      {notice && <p className="notice">{notice}</p>}

      {/* aria-live: TalkBack reads the number out as it changes. */}
      <div className="reading-display" aria-live="polite">
        <span className="reading-display__value">{input || '–'}</span>
        <span className="reading-display__unit">mmol/L</span>
      </div>

      <Keypad onKey={handleKey} />

      {/* role="alert" makes screen readers announce the problem at once. */}
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}

      <BigButton icon="→" onClick={handleNext}>
        Next
      </BigButton>
      <BigButton variant="secondary" icon="←" onClick={onBack}>
        Go back
      </BigButton>
    </main>
  )
}
