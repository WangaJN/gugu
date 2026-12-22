import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { supabase } from '../../lib/supabase.ts'
import { useAdminAuth } from '../auth.tsx'

// Anyone can ASK for access. New accounts are 'pending' and see nothing
// until the owner approves them on the People page.
export function RegisterPage() {
  const auth = useAdminAuth()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (auth.session && !auth.loading) return <Navigate to="/admin" replace />

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (password.length < 10 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      setError('Use at least 10 characters, with letters and numbers.')
      return
    }
    setBusy(true)
    setError(null)
    const { error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: name.trim().slice(0, 80) } },
    })
    setBusy(false)
    if (signUpError) setError(signUpError.message)
  }

  return (
    <main className="admin-auth">
      <h1>Ask for caregiver access</h1>
      <p>After you register, the owner must approve you before you can see anything.</p>
      <form onSubmit={handleSubmit} className="form">
        <label>
          Your name
          <input required maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Email
          <input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Password (at least 10 characters, letters and numbers)
          <input
            type="password"
            required
            minLength={10}
            autoComplete="new-password"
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
          {busy ? 'Registering…' : 'Register'}
        </button>
      </form>
      <p>
        Already registered? <Link to="/admin/login">Sign in</Link>
      </p>
    </main>
  )
}
