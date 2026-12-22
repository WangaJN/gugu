import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useNow } from '../hooks/useNow.ts'
import { supabase } from '../lib/supabase.ts'
import { BigButton } from '../components/BigButton.tsx'
import { usePatientData } from './usePatientData.ts'
import { HomeScreen } from './screens/HomeScreen.tsx'
import { HistoryScreen } from './screens/HistoryScreen.tsx'
import { RecordScreen } from './screens/record/RecordScreen.tsx'
import { MessageScreen } from './screens/MessageScreen.tsx'

type Screen = 'home' | 'record' | 'history'

// Grandma's whole app. Which screen shows is a simple piece of state —
// she never sees web addresses or a back-button history to get lost in.
export function PatientApp() {
  const { t } = useTranslation()
  const [screen, setScreen] = useState<Screen>('home')
  const now = useNow()
  const data = usePatientData()

  // App updates: install a new version quietly, but only while she is on
  // the home screen — never in the middle of recording a reading.
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()
  useEffect(() => {
    if (needRefresh && screen === 'home') void updateServiceWorker(true)
  }, [needRefresh, screen, updateServiceWorker])

  if (data.phase === 'loading') return <MessageScreen title={t('common.loading')} />
  if (data.phase === 'caregiver-account') {
    return (
      <MessageScreen title="This is a caregiver account" body="Grandma's app runs on her own phone.">
        <BigButton icon="→" onClick={() => window.location.assign('/admin')}>
          Open the caregiver dashboard
        </BigButton>
      </MessageScreen>
    )
  }
  if (data.phase === 'not-set-up') return <MessageScreen title={t('notSetUp.title')} body={t('notSetUp.body')} />
  if (data.phase === 'needs-internet' || !data.patient) {
    return (
      <MessageScreen title={t('needsInternet.title')} body={t('needsInternet.body')}>
        <BigButton icon="↻" onClick={() => void data.retry()}>
          {t('needsInternet.retry')}
        </BigButton>
      </MessageScreen>
    )
  }

  const patient = data.patient
  const goHome = () => setScreen('home')

  if (screen === 'record') {
    return (
      <RecordScreen
        typoGuard={{ min: patient.typoGuardMin, max: patient.typoGuardMax }}
        onSave={(reading) => void data.saveReading(reading)}
        onVoid={(id) => void data.voidReading(id)}
        onFinish={goHome}
      />
    )
  }

  if (screen === 'history') {
    return <HistoryScreen readings={data.readings} now={now} timeZone={patient.timeZone} onBack={goHome} />
  }

  return (
    <HomeScreen
      patient={patient}
      now={now}
      slots={data.slots}
      readings={data.readings}
      pendingCount={data.pendingCount}
      failedCount={data.failedCount}
      lastSyncAt={data.lastSyncAt}
      onRecord={() => setScreen('record')}
      onViewHistory={() => setScreen('history')}
      onLanguageChange={(language) => {
        // Best effort now; the next sync retries if this fails (offline).
        void supabase.rpc('set_my_language', { p_language: language })
      }}
    />
  )
}
