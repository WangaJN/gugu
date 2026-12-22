import type { KeypadKey } from '../lib/readingInput.ts'
import { useSettled } from '../hooks/useSettled.ts'

// The layout of the keys, row by row (like a phone dialler).
const KEYS: KeypadKey[] = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'backspace']

// What screen readers say for the two non-digit keys.
const SPOKEN_NAMES: Partial<Record<KeypadKey, string>> = {
  '.': 'Decimal point',
  backspace: 'Delete last number',
}

type KeypadProps = {
  onKey: (key: KeypadKey) => void
}

// The keypad doesn't know or store the number — it only reports which key
// was pressed. The parent decides what that means (separation of concerns).
export function Keypad({ onKey }: KeypadProps) {
  const settled = useSettled()

  return (
    <div className="keypad" role="group" aria-label="Number keypad">
      {KEYS.map((key) => (
        <button
          key={key}
          type="button"
          className={key === 'backspace' ? 'keypad__key keypad__key--delete' : 'keypad__key'}
          aria-label={SPOKEN_NAMES[key]}
          onClick={() => settled && onKey(key)}
        >
          {key === 'backspace' ? '⌫' : key}
        </button>
      ))}
    </div>
  )
}
