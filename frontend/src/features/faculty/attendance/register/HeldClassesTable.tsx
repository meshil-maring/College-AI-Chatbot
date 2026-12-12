import { useState } from 'react'
import type { MarkedClass } from '../../../../types/attendance.ts'
import { formatMoment, heldLabel, markCounts } from '../../../attendance/attendanceLabels.ts'
import { BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import WorkspaceLink from '../../../workspace/WorkspaceLink.tsx'
import { markedClassPath } from '../../classes/classRoutes.ts'
import RecordTable, { CELL_CLASS, ONE_LINE_CELL_CLASS } from '../../classes/tables/RecordTable.tsx'

/** A term has many classes; the newest are the ones people correct. */
const FIRST_ROWS = 10

/** The classes held, newest first. */
export default function HeldClassesTable({
  offeringId,
  sessions,
}: {
  offeringId: string
  sessions: readonly MarkedClass[]
}) {
  const [showAll, setShowAll] = useState(false)
  const rows = showAll ? sessions : sessions.slice(0, FIRST_ROWS)
  return (
    <div className="space-y-3">
      <RecordTable label="Table of classes held" columns={['Class', 'Marks', 'Marked by', 'Open']}>
        {rows.map((session) => {
          const label = heldLabel(session)
          const action = session.can_change ? 'Correct' : 'View'
          return (
            <tr key={session.session_id} className="hover:bg-hover">
              <td data-label="Class" className={`${ONE_LINE_CELL_CLASS} font-medium text-content`}>
                {label}
              </td>
              <td data-label="Marks" className={`${CELL_CLASS} tabular-nums`}>
                {markCounts(session.counts)}
              </td>
              <td data-label="Marked by" className={CELL_CLASS}>
                <div>
                  <p className="text-content">{session.marked_by_name}</p>
                  <p className="text-xs text-muted">{formatMoment(session.marked_at)}</p>
                  {session.changed_at ? (
                    <p className="text-xs text-muted">
                      Corrected by {session.changed_by_name}, {formatMoment(session.changed_at)}
                    </p>
                  ) : null}
                </div>
              </td>
              <td className={ONE_LINE_CELL_CLASS}>
                <WorkspaceLink
                  href={markedClassPath(offeringId, session.session_id)}
                  label={`${action} the class of ${label}`}
                  className={BUTTON_CLASS}
                >
                  {action}
                </WorkspaceLink>
              </td>
            </tr>
          )
        })}
      </RecordTable>
      {sessions.length > FIRST_ROWS ? (
        <button type="button" onClick={() => setShowAll(!showAll)} className={BUTTON_CLASS}>
          {showAll ? `Show the newest ${FIRST_ROWS}` : `Show all ${sessions.length} classes`}
        </button>
      ) : null}
    </div>
  )
}
