import { useState } from 'react'
import { Search } from 'lucide-react'
import type { RegisterStudent } from '../../../../types/attendance.ts'
import AttendanceShare from '../../../attendance/AttendanceShare.tsx'
import { SELECT_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { EmptyBlock, NOT_PROVIDED } from '../../../student/shared/SectionState.tsx'
import { searchStudents } from '../../classes/classLabels.ts'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from '../../classes/tables/RecordTable.tsx'
import { StudentStatus } from '../../classes/tables/StudentTable.tsx'

/** Each student's share of the classes held, with those below the minimum one tap away. */
export default function StudentShareTable({
  students,
  minimum,
}: {
  students: readonly RegisterStudent[]
  minimum: number
}) {
  const [search, setSearch] = useState('')
  const [onlyLow, setOnlyLow] = useState(false)
  const low = students.filter((student) => student.is_low)
  const listed = onlyLow && low.length ? low : students
  const visible = searchStudents(listed, search)
  if (!students.length) return <EmptyBlock message="No students have been placed in this section yet." />
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <label className="relative block w-full sm:max-w-xs">
          <span className="sr-only">Search students</span>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
          />
          <input
            type="search"
            value={search}
            maxLength={128}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name or number"
            className={`${SELECT_CLASS} w-full pl-9`}
          />
        </label>
        {low.length ? (
          <label className="flex min-h-10 cursor-pointer items-center gap-3 text-sm text-content">
            <input type="checkbox" checked={onlyLow} onChange={(event) => setOnlyLow(event.target.checked)} />
            Only below {minimum}% ({low.length})
          </label>
        ) : null}
      </div>
      <p className="text-xs text-muted" aria-live="polite">
        Showing {visible.length} of {students.length} {students.length === 1 ? 'student' : 'students'}
      </p>
      {visible.length ? (
        <RecordTable label="Attendance of each student" columns={['Name', 'Register number', 'Attendance']}>
          {visible.map((student) => (
            <tr key={student.student_id} className="hover:bg-hover">
              <td data-label="Name" className={CELL_CLASS}>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium text-content">
                  {student.name}
                  {student.student_status !== 'active' || !student.is_registered ? (
                    <StudentStatus student={student} />
                  ) : null}
                </div>
              </td>
              <td data-label="Register number" className={ONE_LINE_CELL_CLASS}>
                {student.register_number ?? NOT_PROVIDED}
              </td>
              <td data-label="Attendance" className={CELL_CLASS}>
                <AttendanceShare count={student} minimum={minimum} />
              </td>
            </tr>
          ))}
        </RecordTable>
      ) : (
        <EmptyBlock message="No students match this search." />
      )}
    </div>
  )
}
