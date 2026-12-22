import { useState } from 'react'
import type { NewReading, Reading } from './types.ts'
import { useNow } from './hooks/useNow.ts'
import { mockReadings, mockSchedule } from './mockData.ts'
import { HomeScreen } from './screens/HomeScreen.tsx'
import { ComingSoonScreen } from './screens/ComingSoonScreen.tsx'
import { RecordScreen } from './screens/record/RecordScreen.tsx'

// Which screen is showing. A union type means TypeScript will warn us if
// we ever try to go to a screen that doesn't exist.
type Screen = 'home' | 'record' | 'history'

export default function App() {
  const [screen, setScreen] = useState<Screen>('home')
  const now = useNow()

  // LIFTING STATE UP: readings live here, in the closest component that both
  // the home screen (reads them) and the record screen (adds them) share.
  // For now they're kept in memory only — a page refresh forgets new ones.
  // M8 saves them to the database; M12 keeps them on the phone when offline.
  const [readings, setReadings] = useState<Reading[]>(mockReadings)

  function saveReading(newReading: NewReading) {
    // The "updater function" form, setReadings(current => ...), always
    // works from the latest list. We never change the old array — we build
    // a NEW one, which is how React notices something changed.
    setReadings((current) => {
      if (current.some((reading) => reading.id === newReading.id)) {
        return current // already saved (e.g. a repeat tap): don't duplicate
      }
      return [...current, { ...newReading, unit: 'mmol/L', status: 'active' }]
    })
  }

  function voidReading(readingId: string) {
    setReadings((current) =>
      current.map((reading) =>
        reading.id === readingId ? { ...reading, status: 'voided' } : reading,
      ),
    )
  }

  const goHome = () => setScreen('home')

  // CONDITIONAL RENDERING: return a different screen depending on state.
  // (When the admin dashboard arrives we'll switch to React Router; for
  // three screens, a simple state value is easier to understand.)
  if (screen === 'record') {
    return <RecordScreen onSave={saveReading} onVoid={voidReading} onFinish={goHome} />
  }

  if (screen === 'history') {
    return <ComingSoonScreen title="My readings" milestone="M4" onBack={goHome} />
  }

  // DATA FLOWS DOWN as props; EVENTS FLOW UP as callback functions.
  return (
    <HomeScreen
      name="Gogo"
      now={now}
      slots={mockSchedule}
      readings={readings}
      onRecord={() => setScreen('record')}
      onViewHistory={() => setScreen('history')}
    />
  )
}
