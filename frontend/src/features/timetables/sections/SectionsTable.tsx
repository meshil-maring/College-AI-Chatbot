import type { ListedTimetable } from '../../../types/timetable/classTimetables.ts'
import { Badge, BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { sectionTitle, termTitle } from '../../faculty/classes/classLabels.ts'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from '../../faculty/classes/tables/RecordTable.tsx'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import type { TimetablePlace } from '../timetablePlace.ts'
import { sectionBadges } from './sectionState.ts'

/** Each section, where its timetable stands, and the way to open it. */
export default function SectionsTable({
  sections,
  today,
  place,
}: {
  sections: readonly ListedTimetable[]
  today: string
  place: TimetablePlace
}) {
  return (
    <RecordTable label="Table of section timetables" columns={['Section', 'Term', 'Timetable', 'Open']}>
      {sections.map((item) => {
        const open = item.published_from || item.has_draft ? 'Open' : 'Make timetable'
        return (
          <tr key={item.academic_section_id} className="hover:bg-hover">
            <td data-label="Section" className={CELL_CLASS}>
              <div>
                <p className="font-medium break-words text-content">{sectionTitle(item)}</p>
                <p className="text-xs text-muted">
                  {item.program_name} · {item.semester_name} · {item.department_name}
                </p>
              </div>
            </td>
            <td data-label="Term" className={CELL_CLASS}>
              <div>
                <p>{termTitle(item)}</p>
                {item.period === 'upcoming' ? <p className="text-xs text-muted">Not begun yet</p> : null}
              </div>
            </td>
            <td data-label="Timetable" className={CELL_CLASS}>
              <div className="flex flex-wrap gap-2">
                {sectionBadges(item, today).map((badge) => (
                  <Badge key={badge.text} tone={badge.tone}>
                    {badge.text}
                  </Badge>
                ))}
              </div>
            </td>
            <td className={ONE_LINE_CELL_CLASS}>
              <WorkspaceLink
                href={place.section(item.academic_section_id)}
                label={`${open}: ${sectionTitle(item)}`}
                className={BUTTON_CLASS}
              >
                {open}
              </WorkspaceLink>
            </td>
          </tr>
        )
      })}
    </RecordTable>
  )
}
