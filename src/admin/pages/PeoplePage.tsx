import { useState } from 'react'
import { useAdminAuth } from '../auth.tsx'
import { useAsync } from '../useAsync.ts'
import { fetchPatient, fetchPeople, manageAccess } from '../data.ts'
import type { Person } from '../data.ts'
import { errorMessage } from '../../lib/supabase.ts'
import { formatDateTime } from '../format.ts'

const ROLE_LABEL: Record<string, string> = { owner: 'Owner', caregiver: 'Caregiver', patient: 'Grandma (phone)' }

export function PeoplePage() {
  const { patientId, profile } = useAdminAuth()
  const [message, setMessage] = useState<string | null>(null)
  const { data, error, loading, reload } = useAsync(async () => {
    const [people, patient] = await Promise.all([fetchPeople(patientId!), fetchPatient(patientId!)])
    return { people, patient }
  }, [patientId])

  async function act(action: 'approve' | 'revoke' | 'restore', person: Person) {
    const name = person.display_name || person.email
    const confirmText = {
      approve: `Give ${name} caregiver access to all readings?`,
      revoke: `Switch off access for ${name}? They will be signed out everywhere${person.role === 'patient' ? ', and Grandma’s phone will stop working until restored' : ''}.`,
      restore: `Restore access for ${name}?`,
    }[action]
    if (!window.confirm(confirmText)) return
    setMessage(null)
    try {
      await manageAccess(action, person.id)
      setMessage(`Done: ${action} ${name}.`)
      reload()
    } catch (e) {
      setMessage(errorMessage(e))
    }
  }

  if (loading && !data) return <p className="admin-loading">Loading…</p>
  if (error || !data) return <p className="form-error">Could not load people: {error}</p>

  const tz = data.patient.timeZone
  const pending = data.people.filter((p) => p.status === 'pending')
  const others = data.people.filter((p) => p.status !== 'pending')

  return (
    <div className="page">
      <h1>People</h1>
      {message && <p role="status" className="admin-notice">{message}</p>}

      <section className="panel" aria-labelledby="pending-h">
        <h2 id="pending-h">Waiting for approval ({pending.length})</h2>
        {pending.length === 0 ? (
          <p>No one is waiting.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Email</th>
                <th scope="col">Registered</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.id}>
                  <td>{p.display_name}</td>
                  <td>{p.email}</td>
                  <td>{formatDateTime(p.created_at, tz)}</td>
                  <td className="row">
                    <button type="button" className="btn btn--small" onClick={() => void act('approve', p)}>
                      Approve
                    </button>
                    <button type="button" className="btn btn--small btn--ghost" onClick={() => void act('revoke', p)}>
                      Decline
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted">Only approve people you know. Check the email address with them directly.</p>
      </section>

      <section className="panel" aria-labelledby="people-h">
        <h2 id="people-h">Accounts</h2>
        <table className="table">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Access</th>
              <th scope="col">Action</th>
            </tr>
          </thead>
          <tbody>
            {others.map((p) => (
              <tr key={p.id}>
                <td>{p.display_name}</td>
                <td>{p.email}</td>
                <td>{ROLE_LABEL[p.role ?? ''] ?? '—'}</td>
                <td>{p.status === 'active' ? '✓ Active' : '✗ Switched off'}</td>
                <td>
                  {p.id === profile?.id || p.role === 'owner' ? (
                    <span className="muted">—</span>
                  ) : p.status === 'active' ? (
                    <button type="button" className="btn btn--small btn--ghost" onClick={() => void act('revoke', p)}>
                      Revoke access
                    </button>
                  ) : (
                    <button type="button" className="btn btn--small" onClick={() => void act('restore', p)}>
                      Restore
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
