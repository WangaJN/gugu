import type { ReactNode } from 'react'
import { ScreenHeading } from '../../components/ScreenHeading.tsx'
import { LanguageSwitch } from '../components/LanguageSwitch.tsx'

type MessageScreenProps = {
  title: string
  body?: string
  children?: ReactNode // optional buttons
}

// A simple full-screen message (not set up, no internet, loading…).
export function MessageScreen({ title, body, children }: MessageScreenProps) {
  return (
    <main className="screen">
      <LanguageSwitch />
      <ScreenHeading>{title}</ScreenHeading>
      {body && <p className="next-reading">{body}</p>}
      {children}
    </main>
  )
}
