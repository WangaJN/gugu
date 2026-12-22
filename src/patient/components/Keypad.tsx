import { useTranslation } from 'react-i18next'
import type { KeypadKey } from '../../lib/readingInput.ts'
import { useSettled } from '../../hooks/useSettled.ts'

// The layout of the keys, row by row (like a phone dialler).
const KEYS: KeypadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'backspace']

type KeypadProps = {
  onKey: (key: KeypadKey) => void
}

// The keypad doesn't know or store the number — it only reports which key
// was pressed. The parent decides what that means (separation of concerns).
export function Keypad({ onKey }: KeypadProps) {
  const { t } = useTranslation()
  const settled = useSettled()

  const spokenName = (key: KeypadKey) =>
    key === '.' ? t('record.decimalPoint') : key === 'backspace' ? t('record.deleteKey') : undefined

  return (
    <div className="keypad" role="group" aria-label={t('record.keypadLabel')}>
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          className={key === 'backspace' ? 'keypad__key keypad__key--delete' : 'keypad__key'}
          aria-label={spokenName(key)}
          onClick={() => settled && onKey(key)}
        >
          {key === 'backspace' ? '⌫' : key}
        </button>
      ))}
    </div>
  )
}
