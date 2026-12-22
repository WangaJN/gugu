import { useState } from 'react'
import { useAdminAuth } from '../auth.tsx'
import { useAsync } from '../useAsync.ts'
import { acknowledgeFlag, fetchFlags, fetchPatient } from '../data.ts'
import { FlagList } from '../components/FlagList.tsx'

export function FlagsPage() {
  const { patientId } = useAdminAuth()
  const [openOnly, setOpenOnly] = useState(true)
  const { data, error, loading, reload } = useAsync(async () => {
    const [patient, flags] = await Promise.all([fetchPatient(patientId!), fetchFlags(patientId!, openOnly)])
    return { patient, flags }
  }, [patientId, openOnly])

  return (
    <div className="page">
      <h1>Flags</h1>
      <p className="muted">
        Flags point out things to look at: missed readings, a phone that stopped syncing, reminders that can’t reach
        the phone, and — only if a clinician’s range is entered — readings outside that range. Caregivers are emailed
        about new flags (if email is set up). Grandma never sees flags.
      </p>
      <label className="checkbox">
        <input type="checkbox" checked={openOnly} onChange={(e) => setOpenOnly(e.target.checked)} />
        Only show flags that haven’t been seen
      </label>
      {error && <p className="form-error">Could not load flags: {error}</p>}
      {loading && <p className="admin-loading">Loading…</p>}
      {data && (
        <FlagList
          flags={data.flags}
          timeZone={data.patient.timeZone}
          onAcknowledge={async (id) => {
            await acknowledgeFlag(id)
            reload()
          }}
        />
      )}
    </div>
  )
}
