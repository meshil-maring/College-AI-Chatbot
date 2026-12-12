import { useState } from 'react'
import { Search } from 'lucide-react'
import type { ClassStudent } from '../../../../types/faculty/myClasses.ts'
import { Badge, SELECT_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { EmptyBlock, NOT_PROVIDED } from '../../../student/shared/SectionState.tsx'
import { searchStudents } from '../classLabels.ts'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from './RecordTable.tsx'

const COLUMNS = ['Name', 'Register number', 'University roll number', 'Email', 'Status'] as const
const LEFT_LABEL = { inactive: 'Inactive', graduated: 'Graduated', withdrawn: 'Withdrawn' } as const

export function StudentStatus({ student }: { student: Pick<ClassStudent, 'student_status' | 'is_registered'> }) {
  if (student.student_status !== 'active') return <Badge tone="neutral">{LEFT_LABEL[student.student_status]}</Badge>
  return student.is_registered ? (
    <Badge tone="success">Registered</Badge>
  ) : (
    <Badge tone="warning">Not registered yet</Badge>
  )
}

/** "40 students · 1 no longer active", so the number matches the students who are still here. */
function countStudents(students: readonly ClassStudent[]) {
  const left = students.filter((student) => student.student_status !== 'active').length
  const current = students.length - left
  return `${current} ${current === 1 ? 'student' : 'students'}${left ? ` · ${left} no longer active` : ''}`
}

/** A class or section list with search. Registered students come first. */
export default function StudentTable({ label, students }: { label: string; students: readonly ClassStudent[] }) {
  const [search, setSearch] = useState('')
  const visible = searchStudents(students, search)
  if (!students.length) return <EmptyBlock message="No students have been placed in this section yet." />
  return (
    <div className="space-y-3">
      <label className="relative block sm:max-w-md">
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
          placeholder="Search by name, number or email"
          className={`${SELECT_CLASS} w-full pl-9`}
        />
      </label>
      <p className="text-xs text-muted" aria-live="polite">
        {visible.length === students.length
          ? countStudents(students)
          : `Showing ${visible.length} of ${students.length} students`}
      </p>
      {visible.length ? (
        <RecordTable label={label} columns={COLUMNS}>
          {visible.map((student) => (
            <tr key={student.student_id} className="hover:bg-hover">
              <td data-label="Name" className={`${CELL_CLASS} font-medium text-content`}>
                {student.name}
              </td>
              <td data-label="Register number" className={ONE_LINE_CELL_CLASS}>
                {student.register_number ?? NOT_PROVIDED}
              </td>
              <td data-label="University roll number" className={ONE_LINE_CELL_CLASS}>
                {student.university_roll_number ?? NOT_PROVIDED}
              </td>
              <td data-label="Email" className={`${CELL_CLASS} break-all`}>
                {student.email ?? NOT_PROVIDED}
              </td>
              <td data-label="Status" className={ONE_LINE_CELL_CLASS}>
                <StudentStatus student={student} />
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
