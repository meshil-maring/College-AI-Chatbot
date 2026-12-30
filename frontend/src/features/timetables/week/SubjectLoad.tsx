import type { SectionTimetable, TimetableEntry } from '../../../types/timetable/classTimetables.ts'
import RecordTable, { CELL_CLASS } from '../../faculty/classes/tables/RecordTable.tsx'
import { classCount, teacherText } from '../timetableText.ts'

/** Every subject of the section with its teacher, and how often it stands in the week. */
export default function SubjectLoad({ data, entries }: { data: SectionTimetable; entries: readonly TimetableEntry[] }) {
  return (
    <RecordTable label="Table of subjects in the week" columns={['Subject', 'Teacher', 'In the week']}>
      {data.subjects
        .filter((subject) => subject.is_active)
        .map((subject) => {
          const count = entries.filter((entry) => entry.academic_offering_id === subject.academic_offering_id).length
          return (
            <tr key={subject.academic_offering_id}>
              <td data-label="Subject" className={CELL_CLASS}>
                <div>
                  <p className="font-medium break-words text-content">{subject.subject_name}</p>
                  <p className="text-xs text-muted">
                    {subject.subject_code}
                    {subject.is_required ? '' : ' · Optional subject'}
                  </p>
                </div>
              </td>
              <td data-label="Teacher" className={CELL_CLASS}>
                <span className={subject.teacher_names.length ? 'text-content' : 'text-muted'}>
                  {teacherText(subject)}
                </span>
              </td>
              <td data-label="In the week" className={`${CELL_CLASS} tabular-nums`}>
                {count ? classCount(count) : <span className="text-muted">No class yet</span>}
              </td>
            </tr>
          )
        })}
    </RecordTable>
  )
}
