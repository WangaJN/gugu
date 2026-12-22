import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MeasurementType, NewReading } from '../../../types.ts'
import type { TypoGuard } from '../../../lib/readingInput.ts'
import { createId } from '../../../lib/id.ts'
import { ChooseTypeStep } from './ChooseTypeStep.tsx'
import { EnterValueStep } from './EnterValueStep.tsx'
import { ConfirmStep } from './ConfirmStep.tsx'
import { SavedStep } from './SavedStep.tsx'

type RecordScreenProps = {
  typoGuard: TypoGuard
  onSave: (reading: NewReading) => void
  onVoid: (readingId: string) => void
  onFinish: () => void // go back to the home screen
}

type Step = 'type' | 'value' | 'confirm' | 'saved'

// The recording flow is a small STATE MACHINE: it is always in exactly one
// step, and each button moves it to a specific next step.
//
//   type ──► value ──► confirm ──► saved
//     ▲        │ ▲        │          │
//     └─back───┘ └──back──┘          └─"mistake"──► value (empty)
//
// RecordScreen owns the data the steps share (type, typed text, value), so
// GO BACK keeps what she typed. Each step only displays and reports taps.
export function RecordScreen({ typoGuard, onSave, onVoid, onFinish }: RecordScreenProps) {
  const { t } = useTranslation()
  const [step, setStep] = useState<Step>('type')
  const [measurementType, setMeasurementType] = useState<MeasurementType | null>(null)
  const [input, setInput] = useState('')
  const [value, setValue] = useState<number | null>(null)
  const [savedId, setSavedId] = useState<string | null>(null)
  const [savedOffline, setSavedOffline] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  function handleChooseType(type: MeasurementType) {
    setMeasurementType(type)
    setStep('value')
  }

  function handleValueEntered(enteredValue: number) {
    setValue(enteredValue)
    setStep('confirm')
  }

  function handleSave() {
    if (measurementType === null || value === null) return
    // The id is created HERE, on the phone. If the same reading is ever sent
    // twice (double-tap now, offline retry later), the id shows it's a copy.
    const id = createId()
    onSave({ id, measurementType, valueMmolL: value, measuredAt: new Date().toISOString() })
    setSavedId(id)
    setSavedOffline(!navigator.onLine)
    setNotice(null)
    setStep('saved')
  }

  function handleMistake() {
    if (savedId) onVoid(savedId) // never deleted — marked as voided
    setSavedId(null)
    setInput('')
    setValue(null)
    setNotice(t('record.mistakeNotice'))
    setStep('value')
  }

  // Checking `measurementType === null` here lets TypeScript know it's set
  // in every step below.
  if (step === 'type' || measurementType === null) {
    return <ChooseTypeStep onChoose={handleChooseType} onCancel={onFinish} />
  }

  if (step === 'value' || value === null) {
    return (
      <EnterValueStep
        measurementType={measurementType}
        input={input}
        onInputChange={setInput}
        notice={notice}
        onNext={handleValueEntered}
        onBack={() => setStep('type')}
      />
    )
  }

  if (step === 'confirm') {
    return (
      <ConfirmStep
        measurementType={measurementType}
        value={value}
        typoGuard={typoGuard}
        onSave={handleSave}
        onBack={() => setStep('value')}
      />
    )
  }

  return (
    <SavedStep
      measurementType={measurementType}
      value={value}
      offline={savedOffline}
      onHome={onFinish}
      onMistake={handleMistake}
    />
  )
}
