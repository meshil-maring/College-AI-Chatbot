import type { OwnClass } from '../../../types/timetable/ownTimetable.ts'
import { markClassPath } from '../../faculty/classes/classRoutes.ts'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import { clockTime, teacherText } from '../timetableText.ts'
import RoomLabel from '../week/grid/RoomLabel.tsx'
import type { Viewer } from './ownWeek.ts'

/** A class as its teacher, or a student who takes it, needs to read it. */
export function OwnClassDetails({ item, viewer }: { item: OwnClass; viewer: Viewer }) {
  const isTeacher = viewer === 'teacher'
  return (
    <div className="min-w-0">
      <p className="text-sm font-semibold break-words text-content">
        {item.subject_name} ({item.subject_code})
      </p>
      <p className="text-xs break-words text-muted">
        {isTeacher ? `${item.batch_name} · ${item.section_name}` : teacherText(item)}
      </p>
      {item.room ? <RoomLabel room={item.room} /> : null}
      {item.for_group ? (
        <p className="text-xs text-muted">{isTeacher ? 'Part of the section' : 'Only for a part of your section'}</p>
      ) : null}
    </div>
  )
}

/** For a class of today. Attendance never needs a timetable, so the page itself asks for the day. */
export function MarkAttendanceLink({ item }: { item: OwnClass }) {
  return (
    <WorkspaceLink
      href={markClassPath(item.academic_offering_id)}
      label={`Mark attendance: ${item.subject_name} (${item.subject_code}), ${item.batch_name} · ${item.section_name}, ${clockTime(item.starts_at)}`}
      className="inline-flex min-h-10 items-center rounded-sm text-sm font-semibold text-accent underline-offset-4 hover:underline"
    >
      Mark attendance
    </WorkspaceLink>
  )
}
