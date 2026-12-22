import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MeasurementType } from '../../../types.ts'
import type { KeypadKey, ReadingCheck } from '../../../lib/readingInput.ts'
import { applyKey, checkReadingInput } from '../../../lib/readingInput.ts'
import { BigButton } from '../../../components/BigButton.tsx'
import { ScreenHeading } from '../../../components/ScreenHeading.tsx'
import { Keypad } from '../../components/Keypad.tsx'

type EnterValueStepProps = {
  measurementType: MeasurementType
  input: string // the text typed so far — owned by RecordScreen
  onInputChange: (input: string) => void
  notice: string | null
  onNext: (value: number) => void
  onBack: () => void
}

type Problem = Extract<ReadingCheck, { ok: false }>['reason']
const PROBLEM_KEYS: Record<Problem, string> = {
  empty: 'record.problemEmpty',
  invalid: 'record.problemInvalid',
  zero: 'record.problemZero',
}

// Step 2: type the number on a big keypad.
// A CONTROLLED input: the number shown always comes from props, and every
// key press asks the parent to change it.
export function EnterValueStep({ measurementType, input, onInputChange, notice, onNext, onBack }: EnterValueStepProps) {
  const { t } = useTranslation()
  const [problem, setProblem] = useState<Problem | null>(null)

  function handleKey(key: KeypadKey) {
    setProblem(null) // she's correcting it — clear the old message
    onInputChange(applyKey(input, key))
  }

  function handleNext() {
    const check = checkReadingInput(input)
    if (check.ok) onNext(check.value)
    else setProblem(check.reason)
  }

  return (
    <main className="screen">
      <ScreenHeading>{t('record.typeTitle')}</ScreenHeading>
      <p className="step-context">{t(`measurement.${measurementType}`)}</p>

      {notice && <p className="notice">{notice}</p>}

      {/* aria-live: TalkBack reads the number out as it changes. */}
      <div className="reading-display" aria-live="polite">
        <span className="reading-display__value">{input || '–'}</span>
        <span className="reading-display__unit">mmol/L</span>
      </div>

      <Keypad onKey={handleKey} />

      {problem && (
        <p className="problem" role="alert">
          {t(PROBLEM_KEYS[problem])}
        </p>
      )}

      <BigButton icon="→" onClick={handleNext}>
        {t('record.next')}
      </BigButton>
      <BigButton variant="secondary" icon="←" onClick={onBack}>
        {t('common.goBack')}
      </BigButton>
    </main>
  )
}
