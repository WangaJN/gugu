import { useTranslation } from 'react-i18next'
import { getLocalParts } from '../../lib/time.ts'

type SyncStatusProps = {
  pendingCount: number
  failedCount: number
  lastSyncAt: string | null
  timeZone: string
}

// A calm, plain-language line about whether readings have been sent.
export function SyncStatus({ pendingCount, failedCount, lastSyncAt, timeZone }: SyncStatusProps) {
  const { t } = useTranslation()

  return (
    <div className="sync-status" aria-live="polite">
      {failedCount > 0 && <p className="notice">{t('sync.failed')}</p>}
      {pendingCount > 0 && (
        <p className="notice">
          <span aria-hidden="true">⏳ </span>
          {t('sync.pending', { count: pendingCount })}
        </p>
      )}
      {pendingCount === 0 && lastSyncAt && (
        <p className="sync-status__last">
          <span aria-hidden="true">✓ </span>
          {t('sync.lastSent', { time: getLocalParts(new Date(lastSyncAt), timeZone).timeText })}
        </p>
      )}
    </div>
  )
}
