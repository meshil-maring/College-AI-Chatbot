import type { AttendanceMark } from '../../types/attendance.ts'
import { Badge } from '../admin/staff-faculty/StaffFacultyUI.tsx'
import { MARK_LABEL, MARK_TONE } from './attendanceLabels.ts'

export default function MarkBadge({ mark }: { mark: AttendanceMark | null }) {
  return mark ? <Badge tone={MARK_TONE[mark]}>{MARK_LABEL[mark]}</Badge> : <Badge tone="neutral">No mark</Badge>
}
