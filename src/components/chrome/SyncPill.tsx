import type { SyncStatus } from '../../appState'
import { syncStatusLabel } from '../../appState'

export interface SyncPillProps {
  status: SyncStatus
  className?: string
}

export function SyncPill({ status, className }: SyncPillProps) {
  const classes = ['sync-pill', status, className].filter(Boolean).join(' ')
  return (
    <span className={classes} aria-live="polite">
      {syncStatusLabel(status)}
    </span>
  )
}
