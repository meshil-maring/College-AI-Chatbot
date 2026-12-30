import type { CollegePeriod } from '../../../../types/timetable/classTimetables.ts'
import { periodTimes } from '../../timetableText.ts'

/** The head of a week's table: the day, then each period with its times. */
export default function PeriodHeadings({ periods }: { periods: readonly Omit<CollegePeriod, 'is_break'>[] }) {
  return (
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
  )
}
