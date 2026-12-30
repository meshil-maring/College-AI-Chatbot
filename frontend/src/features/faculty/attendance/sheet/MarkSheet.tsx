import type { AttendanceMark } from '../../../../types/attendance.ts'
import { BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { EmptyBlock } from '../../../student/shared/SectionState.tsx'
import { searchStudents } from '../../classes/classLabels.ts'
import StudentSearch from '../../classes/tables/StudentSearch.tsx'
import MarkRow, { type SheetStudent } from './MarkRow.tsx'

/** Every student with their mark, a search, and one tap for everyone still without a mark. */
export default function MarkSheet({
  label,
  students,
  search,
  onSearch,
  onMark,
  onMarkRest,
  showMissing = false,
  disabled = false,
}: {
  label: string
  students: readonly SheetStudent[]
  search: string
  onSearch: (value: string) => void
  onMark: (studentId: string, mark: AttendanceMark | null) => void
  onMarkRest?: () => void
  showMissing?: boolean
  disabled?: boolean
}) {
  const visible = searchStudents(students, search)
  const missing = students.filter((student) => student.required && !student.mark).length
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <StudentSearch value={search} onSearch={onSearch} />
        {onMarkRest && missing ? (
          <button type="button" onClick={onMarkRest} disabled={disabled} className={BUTTON_CLASS}>
            {students.some((student) => student.mark) ? `Mark the other ${missing} present` : 'Mark everyone present'}
          </button>
        ) : null}
      </div>
      <p className="text-xs text-muted" aria-live="polite">
        {search.trim() ? `Showing ${visible.length} of ${students.length} students` : ''}
      </p>
      {visible.length ? (
        <ul aria-label={label} className="divide-y divide-line border-y border-line">
          {visible.map((student) => (
            <MarkRow
              key={student.student_id}
              student={student}
              needsMark={showMissing && student.required && !student.mark}
              disabled={disabled}
              onMark={onMark}
            />
          ))}
        </ul>
      ) : (
        <EmptyBlock message="No students match this search." />
      )}
    </div>
  )
}
