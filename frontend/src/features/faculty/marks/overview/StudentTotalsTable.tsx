import { useState } from 'react'
import type { StudentTotal } from '../../../../types/faculty/classMarks.ts'
import { EmptyBlock, NOT_PROVIDED } from '../../../student/shared/SectionState.tsx'
import { searchStudents } from '../../classes/classLabels.ts'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from '../../classes/tables/RecordTable.tsx'
import StudentSearch from '../../classes/tables/StudentSearch.tsx'
import { StudentStatus } from '../../classes/tables/StudentTable.tsx'
import { totalText } from '../marksText.ts'

/** Each student's total of the published marks, the same number the student sees. */
export default function StudentTotalsTable({ students }: { students: readonly StudentTotal[] }) {
  const [search, setSearch] = useState('')
  const visible = searchStudents(students, search)
  if (!students.length) return <EmptyBlock message="No students have been placed in this section yet." />
  return (
    <div className="space-y-3">
      <StudentSearch value={search} onSearch={setSearch} />
      <p className="text-xs text-muted" aria-live="polite">
        Showing {visible.length} of {students.length} {students.length === 1 ? 'student' : 'students'}
      </p>
      {visible.length ? (
        <RecordTable label="Total of each student" columns={['Name', 'Register number', 'Total']}>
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
              <td data-label="Total" className={`${ONE_LINE_CELL_CLASS} tabular-nums`}>
                <span className={student.marked_count ? 'font-medium text-content' : 'text-muted'}>
                  {totalText(student)}
                </span>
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
