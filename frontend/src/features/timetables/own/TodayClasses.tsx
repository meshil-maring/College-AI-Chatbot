import type { OwnTimetable } from '../../../types/timetable/ownTimetable.ts'
import { EmptyBlock } from '../../student/shared/SectionState.tsx'
import { clockTime } from '../timetableText.ts'
import { MarkAttendanceLink, OwnClassDetails } from './OwnClassDetails.tsx'
import { noTimetableText, type Viewer } from './ownWeek.ts'

/** Today's classes in the order they are held, for a dashboard. */
export default function TodayClasses({ week, viewer }: { week: OwnTimetable; viewer: Viewer }) {
  const today = week.days.find((day) => day.day === week.today)
  if (!week.has_timetable) return <EmptyBlock message={noTimetableText(week, viewer)} />
  if (today?.holiday) return <EmptyBlock message={`Today is a holiday: ${today.holiday}.`} />
  if (!today?.classes.length) return <EmptyBlock message="You have no classes today." />
  return (
    <ol className="divide-y divide-line">
      {today.classes.map((item) => (
        <li
          key={`${item.academic_offering_id}:${item.period_ids[0]}`}
          className="flex items-start gap-x-4 py-3 first:pt-0 last:pb-0"
        >
          <p className="w-20 shrink-0 text-sm tabular-nums text-content">
            <span className="block font-semibold">{clockTime(item.starts_at)}</span>
            <span className="block text-xs text-muted">to {clockTime(item.ends_at)}</span>
          </p>
          <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-x-4">
            <div className="min-w-0 flex-1 basis-44">
              <OwnClassDetails item={item} viewer={viewer} />
            </div>
            {viewer === 'teacher' ? <MarkAttendanceLink item={item} /> : null}
          </div>
        </li>
      ))}
    </ol>
  )
}
