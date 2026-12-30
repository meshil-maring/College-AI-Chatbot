import type { AssessedStudent } from '../../../../types/faculty/classMarks.ts'
import MarkValue from '../../../marks/MarkValue.tsx'
import { EmptyBlock, NOT_PROVIDED } from '../../../student/shared/SectionState.tsx'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from '../../classes/tables/RecordTable.tsx'

/** The marks for someone who only reads them. */
export default function ScoresTable({ students }: { students: readonly AssessedStudent[] }) {
  if (!students.length) return <EmptyBlock message="Nobody has registered for this subject yet." />
  return (
    <RecordTable label="Marks of each student" columns={['Name', 'Register number', 'Mark']}>
      {students.map((student) => (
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
            <MarkValue mark={student.mark} isBelowPass={student.is_below_pass} />
          </td>
        </tr>
      ))}
    </RecordTable>
  )
}
