import type { SectionTimetable, TimetableClash, TimetableEntry } from '../../../../types/timetable/classTimetables.ts'
import { clockTime, weekdayName } from '../../timetableText.ts'
import { classesAt, classPeriods, type PeriodPlace } from '../weekModel.ts'
import BreakTimes from './BreakTimes.tsx'
import PeriodHeadings from './PeriodHeadings.tsx'
import WeekCell, { type CellMark } from './WeekCell.tsx'

function markAt(clashes: readonly TimetableClash[], place: PeriodPlace): CellMark | null {
  const here = clashes.filter((clash) => clash.weekday === place.weekday && clash.period_id === place.period_id)
  if (!here.length) return null
  return here.some((clash) => clash.blocks) ? 'clash' : 'warning'
}

/**
 * The week with a row for each working day and a column for each period; where space
 * is narrow, a list of periods under each day. With `onOpen` every period is a button.
 */
export default function WeekTable({
  label,
  data,
  entries,
  clashes,
  disabled = false,
  onOpen,
}: {
  label: string
  data: SectionTimetable
  entries: readonly TimetableEntry[]
  /** What the last check found, to point out in its period. */
  clashes: readonly TimetableClash[]
  disabled?: boolean
  onOpen?: (place: PeriodPlace) => void
}) {
  const periods = classPeriods(data)
  return (
    <div className="space-y-2">
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className="ui-card-table-region overflow-x-auto rounded-lg border border-line"
      >
        <table className="ui-card-table w-full table-fixed text-left text-sm">
          <PeriodHeadings periods={periods} />
          <tbody className="divide-y divide-line">
            {data.working_days.map((weekday) => (
              <tr key={weekday}>
                <th
                  scope="row"
                  className="px-3 py-3 align-top font-semibold text-content @max-[840px]:block @max-[840px]:p-0"
                >
                  {weekdayName(weekday)}
                </th>
                {periods.map((period) => {
                  const place = { weekday, period_id: period.period_id }
                  return (
                    <td
                      key={period.period_id}
                      data-label={`${period.name}, ${clockTime(period.starts_at)}`}
                      className="h-px p-1 align-top"
                    >
                      <WeekCell
                        place={place}
                        placeName={`${weekdayName(weekday)}, ${period.name}`}
                        classes={classesAt(entries, place)}
                        data={data}
                        mark={markAt(clashes, place)}
                        disabled={disabled}
                        onOpen={onOpen}
                      />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <BreakTimes periods={data.periods} />
    </div>
  )
}
