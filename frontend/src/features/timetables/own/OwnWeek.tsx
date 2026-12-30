import type { UseQueryResult } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, weekStart } from '../../../lib/days.ts'
import type { OwnTimetable } from '../../../types/timetable/ownTimetable.ts'
import { BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import ClassReadState from '../../faculty/classes/ClassReadState.tsx'
import { SectionCard } from '../../student/shared/SectionState.tsx'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { noTimetableText, type Viewer } from './ownWeek.ts'
import OwnWeekTable from './OwnWeekTable.tsx'

const LOADING = 'Loading your timetable…'

/** One's own timetable, a week at a time. The page around it reads the week that is asked for. */
export default function OwnWeek({
  query,
  asked,
  onAsk,
  viewer,
}: {
  query: UseQueryResult<OwnTimetable>
  /** A day of the week to show, or null for this week. */
  asked: string | null
  onAsk: (day: string | null) => void
  viewer: Viewer
}) {
  const week = query.isError ? undefined : query.data
  const monday = week?.days[0].day ?? (asked && weekStart(asked))
  // Only the server knows which day it is in the college.
  if (!monday) return <ClassReadState query={query} loading={LOADING} />
  const isThisWeek = asked === null || Boolean(week?.days.some((day) => day.day === week.today))
  return (
    <div className="space-y-4">
      <div role="group" aria-label="Choose a week" className="flex flex-wrap gap-2">
        <button type="button" onClick={() => onAsk(addDays(monday, -7))} className={BUTTON_CLASS}>
          <ChevronLeft aria-hidden="true" className="size-4" />
          Previous week
        </button>
        <button
          type="button"
          aria-pressed={isThisWeek}
          onClick={() => onAsk(null)}
          className={`${BUTTON_CLASS} aria-pressed:border-accent aria-pressed:text-accent`}
        >
          This week
        </button>
        <button type="button" onClick={() => onAsk(addDays(monday, 7))} className={BUTTON_CLASS}>
          Next week
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
      <SectionCard title={`${formatDay(monday)} to ${formatDay(addDays(monday, 6))}`} headingId="own-week">
        {!week ? (
          <ClassReadState query={query} loading={LOADING} />
        ) : week.has_timetable ? (
          <OwnWeekTable week={week} viewer={viewer} />
        ) : (
          <div className="space-y-3">
            <p className="max-w-prose text-sm text-muted">{noTimetableText(week, viewer)}</p>
            {week.next_starts_on ? (
              <button type="button" onClick={() => onAsk(week.next_starts_on)} className={BUTTON_CLASS}>
                Show that week
              </button>
            ) : null}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
