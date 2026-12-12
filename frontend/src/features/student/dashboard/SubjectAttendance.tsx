/** Each subject's attendance in the term shown, from the same read as the Attendance page. */

import { BarChart3 } from 'lucide-react'
import { attendancePercent, attendedLabel } from '../../attendance/attendanceLabels.ts'
import ShareBar from '../../attendance/ShareBar.tsx'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import { EmptyBlock } from '../shared/SectionState.tsx'
import { ReadState } from './DashboardStates.tsx'
import type { DashboardAttendance, DashboardRead } from './useDashboardData.ts'

export default function SubjectAttendance({
  attendance,
  onViewAll,
}: {
  attendance: DashboardRead<DashboardAttendance | null>
  onViewAll: () => void
}) {
  return (
    <DashboardPanel
      icon={BarChart3}
      title="Subject Attendance"
      headingId="dashboard-subject-attendance"
      action={attendance.status === 'unavailable' ? undefined : <ViewAllButton onClick={onViewAll} />}
    >
      <ReadState
        read={attendance}
        loadingLabel="Loading your attendance…"
        errorMessage="Unable to load your attendance."
        unavailableMessage="Attendance is unavailable for this account."
      >
        {(data) =>
          data ? (
            <SubjectList data={data} />
          ) : (
            <EmptyBlock message="Your subjects appear here after Semester Registration." />
          )
        }
      </ReadState>
    </DashboardPanel>
  )
}

function SubjectList({ data }: { data: DashboardAttendance }) {
  return (
    <ul className="space-y-4">
      {data.term.subjects.map((subject) => {
        const percent = attendancePercent(subject)
        return (
          <li key={subject.academic_offering_id} className="text-sm">
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 break-words text-content">
                {subject.subject_name} <span className="text-muted">({subject.subject_code})</span>
              </span>
              {percent === null ? null : (
                <span className="shrink-0 font-semibold tabular-nums text-content">{percent}%</span>
              )}
            </div>
            {percent === null ? (
              <p className="text-xs text-muted">No classes yet</p>
            ) : (
              <>
                <ShareBar count={subject} minimum={data.minimum} className="my-2" />
                <p className="text-xs text-muted">
                  {attendedLabel(subject)}
                  {subject.is_low ? <span className="font-semibold text-warning"> · Below {data.minimum}%</span> : null}
                  {subject.is_enrolled ? null : ' · A section you have left'}
                </p>
              </>
            )}
          </li>
        )
      })}
    </ul>
  )
}
