import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'

// The main heading of each screen. When a new step appears, we move focus
// here so a screen reader (TalkBack) announces the new screen straight away.
export function ScreenHeading({ children }: { children: ReactNode }) {
  // useRef gives us a direct handle on the real <h1> element in the page.
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus()
  }, []) // [] = run once, when the heading first appears

  // tabIndex={-1} lets code focus the heading without adding it to the
  // normal Tab order.
  return (
    <h1 ref={headingRef} tabIndex={-1} className="screen-heading">
      {children}
    </h1>
  )
}
