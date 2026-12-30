import type { SubjectClass, TaughtClass } from '../../../../types/faculty/myClasses.ts'
import { Badge, BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import WorkspaceLink from '../../../workspace/WorkspaceLink.tsx'
import { SectionCell, StudentCountCell, TermCell } from './ClassCells.tsx'
import { peopleList, sectionTitle } from '../classLabels.ts'
import { classAttendancePath, classMarksPath, subjectClassPath } from '../classRoutes.ts'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from './RecordTable.tsx'

/** Why a class the member is assigned to does not open yet, or until when they teach it. */
export function TeachingState({ item }: { item: TaughtClass }) {
  if (item.status === 'pending') return <Badge tone="warning">Waiting for approval</Badge>
  if (item.status === 'upcoming') return <Badge tone="info">You start {formatDay(item.starts_on)}</Badge>
  return item.planned_end_on ? <Badge tone="neutral">Until {formatDay(item.planned_end_on)}</Badge> : null
}

/** Subject classes; the section is left out when the page already names it. */
export default function ClassTable({
  label,
  rows,
  showSection = false,
  showTeachers = false,
}: {
  label: string
  rows: readonly (SubjectClass | TaughtClass)[]
  showSection?: boolean
  showTeachers?: boolean
}) {
  const columns = [
    'Subject',
    ...(showSection ? ['Section', 'Term'] : []),
    ...(showTeachers ? ['Teacher'] : []),
    'Students',
    'Open',
  ]
  return (
    <RecordTable label={label} columns={columns}>
      {rows.map((item) => (
        <tr key={item.academic_offering_id} className="hover:bg-hover">
          <td data-label="Subject" className={CELL_CLASS}>
            <div className="space-y-1">
              <p className="font-medium text-content">{item.subject_name}</p>
              <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
                {item.subject_code}
                {item.is_required ? null : <Badge tone="neutral">Optional subject</Badge>}
                {'status' in item ? <TeachingState item={item} /> : null}
              </p>
            </div>
          </td>
          {showSection ? <SectionCell item={item} /> : null}
          {showSection ? <TermCell item={item} /> : null}
          {showTeachers ? (
            <td data-label="Teacher" className={CELL_CLASS}>
              <span className={item.teacher_names.length ? 'text-content' : 'text-muted'}>
                {peopleList(item.teacher_names) || 'No teacher assigned'}
              </span>
            </td>
          ) : null}
          <StudentCountCell item={item} />
          <td className={ONE_LINE_CELL_CLASS}>
            {'can_open' in item && !item.can_open ? (
              <span className="text-xs text-muted">Not open to you yet</span>
            ) : (
              <div className="flex flex-wrap gap-2">
                <WorkspaceLink
                  href={subjectClassPath(item.academic_offering_id)}
                  label={`View students of ${item.subject_name}, ${sectionTitle(item)}`}
                  className={BUTTON_CLASS}
                >
                  View students
                </WorkspaceLink>
                <WorkspaceLink
                  href={classAttendancePath(item.academic_offering_id)}
                  label={`Attendance of ${item.subject_name}, ${sectionTitle(item)}`}
                  className={BUTTON_CLASS}
                >
                  Attendance
                </WorkspaceLink>
                <WorkspaceLink
                  href={classMarksPath(item.academic_offering_id)}
                  label={`Marks of ${item.subject_name}, ${sectionTitle(item)}`}
                  className={BUTTON_CLASS}
                >
                  Marks
                </WorkspaceLink>
              </div>
            )}
          </td>
        </tr>
      ))}
    </RecordTable>
  )
}
