import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { config } from '../../config.ts'
import { supabase } from '../../lib/supabase.ts'
import { BigButton } from '../../components/BigButton.tsx'
import { canInstall, isInstalled, onInstallAvailabilityChange, promptInstall } from '../../pwa/install.ts'
import { MessageScreen } from './MessageScreen.tsx'

type Status = 'working' | 'done' | 'failed'

// Opened from the QR code: https://<site>/setup#t=<one-time code>
//
// The code is after the "#" (the URL "fragment"). Browsers never send the
// fragment to any server, so it can't end up in hosting logs.
export function SetupScreen() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [status, setStatus] = useState<Status>('working')
  const [installable, setInstallable] = useState(canInstall())
  const started = useRef(false)

  useEffect(() => onInstallAvailabilityChange(() => setInstallable(canInstall())), [])

  useEffect(() => {
    // React's StrictMode runs effects twice in development; the code is
    // single-use, so make sure we only send it once.
    if (started.current) return
    started.current = true

    const token = new URLSearchParams(window.location.hash.slice(1)).get('t')
    // Remove the code from the address bar and history straight away.
    window.history.replaceState(null, '', window.location.pathname)

    async function redeem() {
      if (!token) throw new Error('missing code')
      // Plain fetch (no login yet). The publishable key only identifies the project.
      const response = await fetch(`${config.supabaseUrl}/functions/v1/redeem-invite`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: config.supabasePublishableKey },
        body: JSON.stringify({ token }),
      })
      if (!response.ok) throw new Error('invalid code')
      const { tokenHash } = (await response.json()) as { tokenHash: string }
      // Exchange the one-time sign-in token for a normal, lasting session.
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'email' })
      if (error) throw error
    }

    redeem().then(
      () => setStatus('done'),
      () => setStatus('failed'),
    )
  }, [])

  if (status === 'working') return <MessageScreen title={t('setup.working')} />
  if (status === 'failed') return <MessageScreen title={t('setup.failed')} />

  return (
    <MessageScreen title={t('setup.doneTitle')} body={t('setup.installHelp')}>
      {installable && !isInstalled() && (
        <BigButton icon="📲" onClick={async () => setInstallable(!(await promptInstall()))}>
          {t('setup.install')}
        </BigButton>
      )}
      <BigButton variant="secondary" icon="→" onClick={() => navigate('/', { replace: true })}>
        {t('setup.start')}
      </BigButton>
    </MessageScreen>
  )
}
