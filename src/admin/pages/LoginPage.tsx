import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { supabase } from '../../lib/supabase.ts'
import { useAdminAuth } from '../auth.tsx'

export function LoginPage() {
  const auth = useAdminAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (auth.session && !auth.loading) return <Navigate to="/admin" replace />

  async function handleSubmit(event: FormEvent) {
    event.preventDefault() // stop the browser reloading the page
    setBusy(true)
    setError(null)
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    setBusy(false)
    // Same message for wrong email and wrong password: don't reveal which.
    if (signInError) setError('Email or password is not correct (or this account has been switched off).')
  }

  return (
    <main className="admin-auth">
      <h1>Caregiver sign in</h1>
      <form onSubmit={handleSubmit} className="form">
        <label>
          Email
          <input type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p>
        New caregiver? <Link to="/admin/register">Ask for access</Link>
      </p>
      <p className="muted">Forgot your password? Ask the owner to switch your access off and approve a new sign-up.</p>
    </main>
  )
}
