/** The marks published last in the term shown, from the same read as the My Marks page. */

import { FileCheck } from 'lucide-react'
import MarkValue from '../../marks/MarkValue.tsx'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import type { LatestMark } from '../marks/latestMarks.ts'
import { EmptyBlock } from '../shared/SectionState.tsx'
import { formatDate } from '../shared/studentFormat.ts'
import { ReadState } from './DashboardStates.tsx'
import type { DashboardRead } from './useDashboardData.ts'

export default function LatestMarks({
  marks,
  onViewAll,
}: {
  marks: DashboardRead<readonly LatestMark[]>
  onViewAll: () => void
}) {
  return (
    <DashboardPanel
      icon={FileCheck}
      title="Latest Marks"
      headingId="dashboard-marks"
      action={marks.status === 'unavailable' ? undefined : <ViewAllButton onClick={onViewAll} />}
    >
      <ReadState
        read={marks}
        loadingLabel="Loading your marks…"
        errorMessage="Unable to load your marks."
        unavailableMessage="Marks are unavailable for this account."
      >
        {(items) =>
          items?.length ? (
            <ul className="space-y-3">
              {items.map((item) => (
                <li
                  key={item.assessment_id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-sm"
                >
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="break-words text-content">{item.name}</p>
                    <p className="text-xs break-words text-muted">
                      {item.subject_name} · Published {formatDate(item.published_at)}
                    </p>
                  </div>
                  <MarkValue mark={item.mark} maximum={item.maximum} isBelowPass={item.is_below_pass} />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyBlock message="No marks published yet." />
          )
        }
      </ReadState>
    </DashboardPanel>
  )
}
