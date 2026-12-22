import { Link } from 'react-router'
import type { Flag } from '../data.ts'
import { formatDateTime } from '../format.ts'

export const FLAG_TEXT: Record<Flag['kind'], string> = {
  missed_reading: 'Scheduled reading not recorded',
  outside_review_range: 'Reading outside the clinician’s review range',
  phone_not_syncing: 'Phone has not been in touch for over a day',
  notifications_off: 'Reminders can’t reach the phone',
}

type FlagListProps = {
  flags: Flag[]
  timeZone: string
  onAcknowledge?: (flagId: string) => Promise<void>
}

// Flags carry an icon AND words, never colour alone.
export function FlagList({ flags, timeZone, onAcknowledge }: FlagListProps) {
  if (flags.length === 0) return <p>✓ Nothing needs attention.</p>

  return (
    <ul className="flags">
      {flags.map((flag) => {
        const d = flag.details
        const extra = d.slot ? ` — ${d.slot}, ${d.local_date} ${d.local_time ?? ''}` : ''
        const resolved = flag.acknowledged_at
          ? flag.acknowledged_by
            ? `Seen ${formatDateTime(flag.acknowledged_at, timeZone)}`
            : 'Resolved automatically'
          : null
        return (
          <li key={flag.id} className={resolved ? 'flag is-resolved' : 'flag'}>
            <span aria-hidden="true">{resolved ? '✓' : '⚑'} </span>
            <strong>{FLAG_TEXT[flag.kind]}</strong>
            {extra}
            <span className="muted"> · raised {formatDateTime(flag.created_at, timeZone)}</span>
            {flag.reading_id && (
              <>
                {' '}
                <Link to={`/admin/readings/${flag.reading_id}`}>View reading</Link>
              </>
            )}
            {resolved ? (
              <span className="muted"> · {resolved}</span>
            ) : (
              onAcknowledge && (
                <button type="button" className="btn btn--small" onClick={() => void onAcknowledge(flag.id)}>
                  Mark as seen
                </button>
              )
            )}
          </li>
        )
      })}
    </ul>
  )
}
