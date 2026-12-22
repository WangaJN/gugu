import type { DeviceStatus } from '../data.ts'
import { formatDateTime, timeAgo } from '../format.ts'

type PhoneHealthProps = {
  devices: DeviceStatus[]
  timeZone: string
  scheduleChangedAt: string | null
  now: Date
}

// Is the phone in touch, sending readings, and able to get reminders?
export function PhoneHealth({ devices, timeZone, scheduleChangedAt, now }: PhoneHealthProps) {
  if (devices.length === 0) {
    return <p>Not set up yet. The owner can set it up on the “Patient &amp; phone” page.</p>
  }

  return (
    <>
      {devices.map((d) => {
        const scheduleSynced = Boolean(
          d.schedule_fetched_at && scheduleChangedAt && d.schedule_fetched_at >= scheduleChangedAt,
        )
        const canNotify = d.notification_permission === 'granted' && d.push_subscribed
        return (
          <dl key={d.user_id} className="facts">
            <dt>Last in touch</dt>
            <dd>
              {formatDateTime(d.last_seen_at, timeZone)} ({timeAgo(d.last_seen_at, now)})
            </dd>
            <dt>All readings sent</dt>
            <dd>
              {d.pending_count === 0
                ? `✓ Yes (last full sync ${timeAgo(d.last_sync_at, now)})`
                : `⏳ ${d.pending_count} waiting on the phone`}
            </dd>
            <dt>Reminders</dt>
            <dd>{canNotify ? '✓ Notifications on' : `✗ Off (permission: ${d.notification_permission ?? 'unknown'})`}</dd>
            <dt>Latest schedule on phone</dt>
            <dd>{scheduleSynced ? '✓ Yes' : '⏳ Not yet — it updates next time the app opens'}</dd>
            <dt>App version</dt>
            <dd>{d.app_version ?? '—'}</dd>
          </dl>
        )
      })}
    </>
  )
}
