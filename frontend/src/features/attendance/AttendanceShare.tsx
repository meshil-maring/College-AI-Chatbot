import type { AttendanceCount } from '../../types/attendance.ts'
import { Badge } from '../admin/staff-faculty/StaffFacultyUI.tsx'
import { attendancePercent, attendedLabel } from './attendanceLabels.ts'
import ShareBar from './ShareBar.tsx'

/**
 * The share of classes attended: the number, a bar that marks the minimum, and
 * a written warning when it is low. Nothing is shown as zero before a class was held.
 */
export default function AttendanceShare({ count, minimum }: { count: AttendanceCount; minimum: number }) {
  const percent = attendancePercent(count)
  if (percent === null) return <p className="text-sm text-muted">No classes yet</p>
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="w-14 text-sm font-semibold tabular-nums text-content">{percent}%</span>
        <ShareBar count={count} minimum={minimum} className="w-28" />
        {count.is_low ? <Badge tone="warning">Below {minimum}%</Badge> : null}
      </div>
      <p className="text-xs text-muted">{attendedLabel(count)}</p>
    </div>
  )
}
