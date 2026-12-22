import { useEffect, useState } from 'react'

// A CUSTOM HOOK: a reusable function that uses React's built-in hooks.
// It gives a component the current time and refreshes it regularly, so the
// home screen stays correct if Grandma leaves the app open all morning.
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date())

  // useEffect runs code AFTER React has drawn the screen — the place for
  // things outside React, like timers. The function we return is the
  // "cleanup": React calls it when the component disappears, so the timer
  // doesn't keep running forever.
  useEffect(() => {
    const timerId = setInterval(() => setNow(new Date()), intervalMs)
    return () => clearInterval(timerId)
  }, [intervalMs])

  return now
}
