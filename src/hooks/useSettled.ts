import { useEffect, useState } from 'react'

// Returns false for the first moment after a component appears, then true.
//
// Why: older users often double-tap. The second tap of a double-tap on
// "SAVE" would otherwise land on whatever button appears in the same place
// on the NEXT screen. Buttons use this to ignore taps until they've been
// visible for a short moment.
export function useSettled(delayMs = 500): boolean {
  const [settled, setSettled] = useState(false)

  useEffect(() => {
    const timerId = setTimeout(() => setSettled(true), delayMs)
    return () => clearTimeout(timerId) // cleanup if the component disappears first
  }, [delayMs])

  return settled
}
