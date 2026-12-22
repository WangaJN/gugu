import type { ReactNode } from 'react'
import { useSettled } from '../hooks/useSettled.ts'

// A REUSABLE component: every large button in Grandma's app uses this, so
// they all look and behave the same (consistent layouts help her).
type BigButtonProps = {
  children: ReactNode // whatever is written between <BigButton> and </BigButton>
  onClick: () => void // a function to call when tapped
  // "?" means optional. `before`/`after` are the two measurement buttons,
  // which differ by icon, wording AND style — never by colour alone.
  variant?: 'primary' | 'secondary' | 'before' | 'after'
  icon?: string
}

export function BigButton({ children, onClick, variant = 'primary', icon }: BigButtonProps) {
  const settled = useSettled()

  function handleClick() {
    if (!settled) return // ignore the second half of a double-tap
    onClick()
  }

  return (
    <button type="button" className={`big-button big-button--${variant}`} onClick={handleClick}>
      {/* `icon && ...` means: only draw this span if an icon was given.
          aria-hidden stops screen readers reading the symbol aloud. */}
      {icon && (
        <span className="big-button__icon" aria-hidden="true">
          {icon}
        </span>
      )}
      <span>{children}</span>
    </button>
  )
}
