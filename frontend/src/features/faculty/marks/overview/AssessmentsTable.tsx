import type { Assessment } from '../../../../types/faculty/classMarks.ts'
import { Badge, BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { KIND_LABEL } from '../../../marks/marksLabels.ts'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import WorkspaceLink from '../../../workspace/WorkspaceLink.tsx'
import { assessmentPath } from '../../classes/classRoutes.ts'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from '../../classes/tables/RecordTable.tsx'
import { averageText, marksSummary } from '../marksText.ts'

function openLabel(item: Assessment) {
  if (!item.can_change) return 'View'
  return item.published_at ? 'Correct' : 'Enter marks'
}

/** The tests, assignments and practicals of a class, newest first. */
export default function AssessmentsTable({
  offeringId,
  assessments,
}: {
  offeringId: string
  assessments: readonly Assessment[]
}) {
  return (
    <RecordTable label="Table of tests and assignments" columns={['Name', 'Status', 'Marks', 'Class average', 'Open']}>
      {assessments.map((item) => (
        <tr key={item.assessment_id} className="hover:bg-hover">
          <td data-label="Name" className={CELL_CLASS}>
            <div>
              <p className="font-medium break-words text-content">{item.name}</p>
              <p className="text-xs text-muted">
                {KIND_LABEL[item.kind]} · {formatDay(item.held_on)}
              </p>
            </div>
          </td>
          <td data-label="Status" className={ONE_LINE_CELL_CLASS}>
            {item.published_at ? <Badge tone="success">Published</Badge> : <Badge tone="warning">Draft</Badge>}
          </td>
          <td data-label="Marks" className={`${CELL_CLASS} tabular-nums`}>
            {marksSummary(item)}
          </td>
          <td data-label="Class average" className={`${ONE_LINE_CELL_CLASS} tabular-nums`}>
            {averageText(item)}
          </td>
          <td className={ONE_LINE_CELL_CLASS}>
            <WorkspaceLink
              href={assessmentPath(offeringId, item.assessment_id)}
              label={`${openLabel(item)}: ${item.name}`}
              className={BUTTON_CLASS}
            >
              {openLabel(item)}
            </WorkspaceLink>
          </td>
        </tr>
      ))}
    </RecordTable>
  )
}
