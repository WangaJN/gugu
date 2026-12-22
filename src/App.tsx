import { useState } from 'react'
import { useNow } from './hooks/useNow.ts'
import { mockReadings, mockSchedule } from './mockData.ts'
import { HomeScreen } from './screens/HomeScreen.tsx'
import { ComingSoonScreen } from './screens/ComingSoonScreen.tsx'

// Which screen is showing. A union type means TypeScript will warn us if
// we ever try to go to a screen that doesn't exist.
type Screen = 'home' | 'record' | 'history'

export default function App() {
  // STATE lives here, at the top, because App decides which screen shows.
  const [screen, setScreen] = useState<Screen>('home')
  const now = useNow()

  const goHome = () => setScreen('home')

  // CONDITIONAL RENDERING: return a different screen depending on state.
  // (When the admin dashboard arrives we'll switch to React Router; for
  // three screens, a simple state value is easier to understand.)
  if (screen === 'record') {
    return <ComingSoonScreen title="Record blood sugar" milestone="M3" onBack={goHome} />
  }

  if (screen === 'history') {
    return <ComingSoonScreen title="My readings" milestone="M4" onBack={goHome} />
  }

  // DATA FLOWS DOWN as props; EVENTS FLOW UP as callback functions.
  // HomeScreen can't change `screen` itself — it calls onRecord, and App does.
  return (
    <HomeScreen
      name="Gogo"
      now={now}
      slots={mockSchedule}
      readings={mockReadings}
      onRecord={() => setScreen('record')}
      onViewHistory={() => setScreen('history')}
    />
  )
}
