import { useAdminAuth } from '../auth.tsx'

// Shown to signed-in accounts that may not see the dashboard (yet).
export function WaitingPage() {
  const auth = useAdminAuth()
  const status = auth.profile?.status

  let message = 'Your account is waiting for the owner to approve it. Please check back later.'
  if (auth.profile?.kind === 'patient') message = "This is Grandma's account. The dashboard is for caregivers."
  else if (status === 'disabled') message = 'Your access has been switched off. Please contact the owner.'
  else if (status === 'active' && !auth.patientId) message = 'Your account is active but not linked to a patient yet.'

  return (
    <main className="admin-auth">
      <h1>Caregiver dashboard</h1>
      <p role="status">{message}</p>
      <div className="row">
        <button type="button" className="btn" onClick={() => void auth.refresh()}>
          Check again
        </button>
        <button type="button" className="btn btn--ghost" onClick={() => void auth.signOut()}>
          Sign out
        </button>
      </div>
    </main>
  )
}
