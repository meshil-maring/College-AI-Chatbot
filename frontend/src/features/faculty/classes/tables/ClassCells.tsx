import type { ClassCounts, ClassSectionLabel } from '../../../../types/faculty/myClasses.ts'
import { Badge } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { sectionTitle, termTitle } from '../classLabels.ts'
import { CELL_CLASS, ONE_LINE_CELL_CLASS } from './RecordTable.tsx'

/** Batch and section with the program and semester beneath. */
export function SectionCell({ item }: { item: ClassSectionLabel }) {
  return (
    <td data-label="Section" className={CELL_CLASS}>
      <div>
        <p className="font-medium text-content">{sectionTitle(item)}</p>
        <p className="text-xs text-muted">
          {item.program_name} · {item.semester_name}
        </p>
      </div>
    </td>
  )
}

/** The dated term, marked when it is not the running one. */
export function TermCell({ item }: { item: ClassSectionLabel }) {
  return (
    <td data-label="Term" className={ONE_LINE_CELL_CLASS}>
      <div className="flex flex-wrap items-center gap-2 text-content">
        {termTitle(item)}
        {item.period === 'upcoming' ? <Badge tone="info">Upcoming term</Badge> : null}
        {item.period === 'earlier' ? <Badge tone="neutral">Earlier term</Badge> : null}
      </div>
    </td>
  )
}

export function StudentCountCell({ item }: { item: ClassCounts }) {
  return (
    <td data-label="Students" className={ONE_LINE_CELL_CLASS}>
      <div className="tabular-nums">
        <p className="text-content">{item.registered_count} registered</p>
        {item.not_registered_count ? (
          <p className="text-xs text-warning">{item.not_registered_count} not registered yet</p>
        ) : null}
      </div>
    </td>
  )
}
