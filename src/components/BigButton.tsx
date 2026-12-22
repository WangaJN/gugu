import type { ReactNode } from 'react'

// A REUSABLE component: every large button in Grandma's app uses this, so
// they all look and behave the same (consistent layouts help her).
type BigButtonProps = {
  children: ReactNode // whatever is written between <BigButton> and </BigButton>
  onClick: () => void // a function to call when tapped
  variant?: 'primary' | 'secondary' // "?" means optional
  icon?: string
}

export function BigButton({ children, onClick, variant = 'primary', icon }: BigButtonProps) {
  return (
    <button type="button" className={`big-button big-button--${variant}`} onClick={onClick}>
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
