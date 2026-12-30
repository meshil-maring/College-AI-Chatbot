import type { OwnDay, OwnTimetable } from '../../../types/timetable/ownTimetable.ts'
import { Badge } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { periodTimes, weekdayName } from '../timetableText.ts'
import BreakTimes from '../week/grid/BreakTimes.tsx'
import PeriodHeadings from '../week/grid/PeriodHeadings.tsx'
import { MarkAttendanceLink, OwnClassDetails } from './OwnClassDetails.tsx'
import { dayCells, weekColumns, type DayCell, type Viewer } from './ownWeek.ts'

/**
 * One's own classes, a row for each day and a column for each period; where space is
 * narrow, only the classes of each day under its name.
 */
export default function OwnWeekTable({ week, viewer }: { week: OwnTimetable; viewer: Viewer }) {
  const columns = weekColumns(week)
  const days = week.days.filter((day) => day.is_working_day || day.classes.length)
  return (
    <div className="space-y-2">
      <div
        role="region"
        aria-label="Your classes this week"
        tabIndex={0}
        className="ui-card-table-region overflow-x-auto rounded-lg border border-line"
      >
        <table className="ui-card-table w-full table-fixed text-left text-sm">
          <PeriodHeadings periods={columns} />
          <tbody className="divide-y divide-line">
            {days.map((day) => {
              const isToday = day.day === week.today
              return (
                <tr key={day.day} aria-current={isToday ? 'date' : undefined}>
                  <th
                    scope="row"
                    className="px-3 py-3 align-top font-semibold text-content @max-[840px]:block @max-[840px]:h-auto @max-[840px]:p-0"
                  >
                    {weekdayName(day.weekday)}
                    <span className="block text-xs font-normal text-muted">{formatDay(day.day)}</span>
                    {isToday ? (
                      <span className="mt-1 block">
                        <Badge tone="accent">Today</Badge>
                      </span>
                    ) : null}
                  </th>
                  {day.classes.length ? (
                    dayCells(day, columns).map((cell) => (
                      <ClassCell key={cell.key} cell={cell} viewer={viewer} isToday={isToday} />
                    ))
                  ) : (
                    <td colSpan={columns.length} className="px-2 py-3 align-top text-muted">
                      {emptyDay(day)}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <BreakTimes periods={week.periods} />
    </div>
  )
}

const emptyDay = (day: OwnDay) => (day.holiday ? `Holiday: ${day.holiday}` : 'No classes')

function ClassCell({ cell, viewer, isToday }: { cell: DayCell; viewer: Viewer; isToday: boolean }) {
  if (!cell.classes.length)
    return (
      <td className="px-2 py-3 align-top text-muted @max-[840px]:hidden!">
        <span aria-hidden="true">–</span>
        <span className="sr-only">No class</span>
      </td>
    )
  return (
    <td colSpan={cell.span} data-label={periodTimes(cell)} className="p-1 align-top">
      <div className="w-full space-y-2 rounded-lg border border-line bg-raised p-2">
        {cell.classes.map((item) => (
          <div key={item.academic_offering_id}>
            <OwnClassDetails item={item} viewer={viewer} />
            {isToday && viewer === 'teacher' ? <MarkAttendanceLink item={item} /> : null}
          </div>
        ))}
      </div>
    </td>
  )
}
