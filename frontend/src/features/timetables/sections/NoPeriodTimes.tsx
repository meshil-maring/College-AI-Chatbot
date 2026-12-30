import { PRIMARY_BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import type { TimetablePlace } from '../timetablePlace.ts'

/** A timetable needs the college day first. Says who sets it, with the way there. */
export default function NoPeriodTimes({ place }: { place: TimetablePlace }) {
  return (
    <div className="space-y-3 rounded-xl border border-line bg-surface p-4 sm:p-5">
      <h2 className="text-section font-semibold text-content">Period times come first</h2>
      <p className="max-w-prose text-sm text-muted">
        {place.setsCollegeDay
          ? 'Set the working days and period times once for the whole college. Then you can make timetables.'
          : 'An administrator has not set the working days and period times yet. You can make timetables after that.'}
      </p>
      {place.setsCollegeDay ? (
        <WorkspaceLink href={place.collegeDay} className={PRIMARY_BUTTON_CLASS}>
          Set period times
        </WorkspaceLink>
      ) : null}
    </div>
  )
}
