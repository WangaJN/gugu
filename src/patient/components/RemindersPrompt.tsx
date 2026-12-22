import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { BigButton } from '../../components/BigButton.tsx'
import { enableReminders, notificationPermission } from '../../pwa/push.ts'
import type { PermissionState } from '../../pwa/push.ts'

// Asks for notification permission — only when Grandma taps the button
// (browsers ignore permission requests that don't follow a tap).
export function RemindersPrompt() {
  const { t } = useTranslation()
  const [permission, setPermission] = useState<PermissionState>(notificationPermission())

  if (permission === 'unsupported' || permission === 'granted') return null

  if (permission === 'denied') {
    return <p className="notice">{t('reminders.denied')}</p>
  }

  return (
    <div className="reminders-prompt">
      <p className="next-reading">{t('reminders.explain')}</p>
      <BigButton variant="secondary" icon="🔔" onClick={async () => setPermission(await enableReminders())}>
        {t('reminders.turnOn')}
      </BigButton>
    </div>
  )
}
