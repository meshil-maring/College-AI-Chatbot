import type { MarkedClass } from '../../../../types/attendance.ts'
import { formatMoment } from '../../../attendance/attendanceLabels.ts'
import { SELECT_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { SectionCard } from '../../../student/shared/SectionState.tsx'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import WorkspaceLink from '../../../workspace/WorkspaceLink.tsx'
import { markedClassPath } from '../../classes/classRoutes.ts'
import { CLEAR_OF_BARS } from '../../shared/SaveBar.tsx'

/**
 * The day of the class. A day that already has one asks whether this is another:
 * saving the same class twice would count against everyone who missed it.
 */
export default function ClassDayFields({
  heldOn,
  from,
  until,
  sameDay,
  offeringId,
  isAnother,
  disabled,
  onDay,
  onAnother,
}: {
  heldOn: string
  from: string
  until: string
  sameDay: readonly MarkedClass[]
  offeringId: string
  isAnother: boolean
  disabled: boolean
  onDay: (day: string) => void
  onAnother: (another: boolean) => void
}) {
  return (
    <SectionCard title="Class" headingId="mark-class-day">
      <label htmlFor="class-day" className="block text-sm font-medium text-content">
        Day of the class
      </label>
      <input
        id="class-day"
        type="date"
        required
        value={heldOn}
        min={from}
        max={until}
        disabled={disabled}
        aria-describedby="class-day-help"
        onChange={(event) => onDay(event.target.value)}
        className={`${SELECT_CLASS} ${CLEAR_OF_BARS} mt-2 w-full sm:w-56`}
      />
      <p id="class-day-help" className="mt-1 text-xs text-muted">
        {from === until ? `Only ${formatDay(from)} can be marked.` : `From ${formatDay(from)} to ${formatDay(until)}.`}
      </p>
      {sameDay.length ? (
        <div className="mt-4 space-y-3 rounded-lg border border-warning bg-warning-bg p-3 text-sm text-content">
          <p className="font-semibold text-warning">
            {sameDay.length === 1 ? 'This day already has a class.' : `This day already has ${sameDay.length} classes.`}
          </p>
          <ul className="space-y-1">
            {[...sameDay].reverse().map((session) => (
              <li key={session.session_id}>
                <WorkspaceLink
                  href={markedClassPath(offeringId, session.session_id)}
                  className="font-semibold text-accent underline underline-offset-4"
                >
                  Open class {session.class_number}
                </WorkspaceLink>
                <span className="text-muted">
                  {' '}
                  marked by {session.marked_by_name}, {formatMoment(session.marked_at)}
                </span>
              </li>
            ))}
          </ul>
          <label className="flex min-h-10 cursor-pointer items-center gap-3">
            <input
              id="another-class"
              type="checkbox"
              checked={isAnother}
              disabled={disabled}
              onChange={(event) => onAnother(event.target.checked)}
              className={CLEAR_OF_BARS}
            />
            <span>Another class was held that day. Save this one as class {sameDay.length + 1}.</span>
          </label>
        </div>
      ) : null}
    </SectionCard>
  )
}
