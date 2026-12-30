import type { SectionTimetable, TimetableClash, TimetableEntry } from '../../../../types/timetable/classTimetables.ts'
import { clockTime, periodTimes, weekdayName } from '../../timetableText.ts'
import { classesAt, classPeriods, type PeriodPlace } from '../weekModel.ts'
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
  const breaks = data.periods.filter((period) => period.is_break)
  return (
    <div className="space-y-2">
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className="ui-card-table-region overflow-x-auto rounded-lg border border-line"
      >
        <table className="ui-card-table w-full table-fixed text-left text-sm">
          <thead className="bg-raised text-xs text-muted">
            <tr>
              <th scope="col" className="w-28 px-3 py-3 font-medium">
                Day
              </th>
              {periods.map((period) => (
                <th key={period.period_id} scope="col" className="w-32 px-2 py-3 align-bottom font-medium">
                  <span className="block break-words text-content">{period.name}</span>
                  <span className="block font-normal">{periodTimes(period)}</span>
                </th>
              ))}
            </tr>
          </thead>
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
      {breaks.length ? (
        <p className="text-xs text-muted">
          Breaks: {breaks.map((period) => `${period.name}, ${periodTimes(period)}`).join(' · ')}
        </p>
      ) : null}
    </div>
  )
}
