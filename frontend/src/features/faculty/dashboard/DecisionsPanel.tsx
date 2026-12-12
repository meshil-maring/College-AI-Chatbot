/** What waits for a Head of Department, with the page where each is decided. */

import type { UseQueryResult } from '@tanstack/react-query'
import { ArrowLeftRight, BookOpenCheck, ClipboardCheck, type LucideIcon } from 'lucide-react'
import { Badge } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { ErrorBlock, LoadingBlock } from '../../student/shared/SectionState.tsx'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import type { WaitingDecisions } from './useWaitingDecisions.ts'

function DecisionRow({
  icon: Icon,
  title,
  about,
  query,
  action,
  onOpen,
}: {
  icon: LucideIcon
  title: string
  about: string
  query: UseQueryResult<number>
  action: string
  onOpen: () => void
}) {
  const loaded = !query.isError && query.data !== undefined
  return (
    <li className="flex min-w-0 flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-warning-bg text-accent">
        <Icon aria-hidden="true" className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1 basis-40">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-content">{title}</p>
          {loaded ? (
            <Badge tone={query.data ? 'warning' : 'neutral'}>
              {query.data ? `${query.data} waiting` : 'None waiting'}
            </Badge>
          ) : null}
        </div>
        <p className="text-sm text-muted">{about}</p>
      </div>
      {loaded ? (
        <ViewAllButton label={action} onClick={onOpen} />
      ) : query.isError ? (
        <ErrorBlock message="Unable to load." onRetry={() => void query.refetch()} />
      ) : (
        <LoadingBlock label="Loading…" />
      )}
    </li>
  )
}

export default function DecisionsPanel({
  decisions,
  onOpenTransfers,
  onOpenTeaching,
}: {
  decisions: WaitingDecisions
  onOpenTransfers: () => void
  onOpenTeaching: () => void
}) {
  return (
    <DashboardPanel icon={ClipboardCheck} title="Waiting for your decision" headingId="dashboard-decisions">
      <ul className="divide-y divide-line">
        <DecisionRow
          icon={ArrowLeftRight}
          title="Transfers"
          about="Students asking to move into your department"
          query={decisions.transfers}
          action="Review transfers"
          onOpen={onOpenTransfers}
        />
        <DecisionRow
          icon={BookOpenCheck}
          title="Teaching"
          about="Teachers from other departments proposed for your subjects"
          query={decisions.teaching}
          action="Review teaching"
          onOpen={onOpenTeaching}
        />
      </ul>
    </DashboardPanel>
  )
}
