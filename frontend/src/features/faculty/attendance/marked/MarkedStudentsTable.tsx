import type { MarkedStudent } from '../../../../types/attendance.ts'
import MarkBadge from '../../../attendance/MarkBadge.tsx'
import { EmptyBlock, NOT_PROVIDED } from '../../../student/shared/SectionState.tsx'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from '../../classes/tables/RecordTable.tsx'

/** The marks of one class for someone who only reads them. */
export default function MarkedStudentsTable({ students }: { students: readonly MarkedStudent[] }) {
  const marked = students.filter((student) => student.mark)
  if (!marked.length) return <EmptyBlock message="Nobody has a mark in this class." />
  return (
    <RecordTable label="Marks of this class" columns={['Name', 'Register number', 'Mark']}>
      {marked.map((student) => (
        <tr key={student.student_id} className="hover:bg-hover">
          <td data-label="Name" className={CELL_CLASS}>
            <div>
              <p className="font-medium text-content">{student.name}</p>
              {student.in_class ? null : <p className="text-xs text-muted">No longer in this class</p>}
            </div>
          </td>
          <td data-label="Register number" className={ONE_LINE_CELL_CLASS}>
            {student.register_number ?? NOT_PROVIDED}
          </td>
          <td data-label="Mark" className={ONE_LINE_CELL_CLASS}>
            <MarkBadge mark={student.mark} />
          </td>
        </tr>
      ))}
    </RecordTable>
  )
}
