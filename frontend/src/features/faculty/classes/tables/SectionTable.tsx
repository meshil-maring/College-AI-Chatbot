import type { ClassSection } from '../../../../types/faculty/myClasses.ts'
import { BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import WorkspaceLink from '../../../workspace/WorkspaceLink.tsx'
import { SectionCell, StudentCountCell, TermCell } from './ClassCells.tsx'
import { sectionTitle } from '../classLabels.ts'
import { classSectionPath } from '../classRoutes.ts'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from './RecordTable.tsx'

/** Whole sections; the Class In-Charge column helps a Head who looks after several. */
export default function SectionTable({
  label,
  rows,
  showInCharge = false,
}: {
  label: string
  rows: readonly ClassSection[]
  showInCharge?: boolean
}) {
  const columns = ['Section', 'Term', ...(showInCharge ? ['Class In-Charge'] : []), 'Students', 'Open']
  return (
    <RecordTable label={label} columns={columns}>
      {rows.map((item) => (
        <tr key={item.academic_section_id} className="hover:bg-hover">
          <SectionCell item={item} />
          <TermCell item={item} />
          {showInCharge ? (
            <td data-label="Class In-Charge" className={CELL_CLASS}>
              <span className={item.class_in_charge_name ? 'text-content' : 'text-muted'}>
                {item.class_in_charge_name ?? 'Not appointed'}
              </span>
            </td>
          ) : null}
          <StudentCountCell item={item} />
          <td className={ONE_LINE_CELL_CLASS}>
            <WorkspaceLink
              href={classSectionPath(item.academic_section_id)}
              label={`View section ${sectionTitle(item)}`}
              className={BUTTON_CLASS}
            >
              View section
            </WorkspaceLink>
          </td>
        </tr>
      ))}
    </RecordTable>
  )
}
