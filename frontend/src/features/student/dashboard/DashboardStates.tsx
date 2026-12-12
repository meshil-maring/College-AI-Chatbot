/** "Coming soon" labels and the loading, error and unavailable states of the student dashboard. */

import type { ReactNode } from 'react'
import { Hourglass } from 'lucide-react'
import { ErrorBlock, LoadingBlock } from '../shared/SectionState.tsx'
import type { DashboardRead } from './useDashboardData.ts'

/** Small pill marking a feature whose backend API does not exist yet. */
export function ComingSoonBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-warning bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning">
      <Hourglass aria-hidden="true" className="h-3 w-3" />
      Coming soon
    </span>
  )
}

/** Panel body for a feature that is not available yet. */
export function ComingSoon({ message }: { message: string }) {
  return (
    <div role="status" className="flex flex-col items-start gap-2 py-4">
      <ComingSoonBadge />
      <p className="text-sm text-muted">{message}</p>
    </div>
  )
}

/** Shared loading / error / unavailable handling for one dashboard read. */
export function ReadState<T>({
  read,
  loadingLabel,
  errorMessage,
  unavailableMessage,
  children,
}: {
  read: DashboardRead<T>
  loadingLabel: string
  errorMessage: string
  unavailableMessage: string
  children: (data: T | null) => ReactNode
}) {
  if (read.status === 'unavailable') return <p className="text-sm text-muted">{unavailableMessage}</p>
  if (read.status === 'loading') return <LoadingBlock label={loadingLabel} />
  if (read.status === 'error') return <ErrorBlock message={errorMessage} onRetry={read.retry} />
  return <>{children(read.data)}</>
}
