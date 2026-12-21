import { useState } from 'react'
import { Greeting } from './Greeting.tsx'

// App is the top-level component: every other component lives inside it.
export default function App() {
  // STATE is data that can change while the app is open.
  // useState(0) gives back two things:
  //   practiceCount     — the current value (starts at 0)
  //   setPracticeCount  — the function we call to change it
  // Calling setPracticeCount makes React re-run App() and update the screen.
  const [practiceCount, setPracticeCount] = useState(0)

  // An EVENT HANDLER: a function that runs when something happens (a tap).
  function handlePracticeTap() {
    setPracticeCount(practiceCount + 1)
  }

  return (
    <main className="home">
      {/* Using a component and passing it a prop: name="Gogo" */}
      <Greeting name="Gogo" />

      <button type="button" className="big-button" onClick={handlePracticeTap}>
        Practice tap
      </button>

      <p className="status" aria-live="polite">
        You have tapped {practiceCount} {practiceCount === 1 ? 'time' : 'times'}.
      </p>
    </main>
  )
}
