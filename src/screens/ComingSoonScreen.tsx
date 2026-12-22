import { BigButton } from '../components/BigButton.tsx'

// Temporary stand-in for screens we haven't built yet.
type ComingSoonScreenProps = {
  title: string
  milestone: string
  onBack: () => void
}

export function ComingSoonScreen({ title, milestone, onBack }: ComingSoonScreenProps) {
  return (
    <main className="screen">
      <h1 className="greeting">{title}</h1>
      <p className="next-reading">This screen is built in {milestone}.</p>
      <BigButton variant="secondary" icon="←" onClick={onBack}>
        Go back
      </BigButton>
    </main>
  )
}
