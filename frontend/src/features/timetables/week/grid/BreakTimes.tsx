import type { CollegePeriod } from '../../../../types/timetable/classTimetables.ts'
import { periodTimes } from '../../timetableText.ts'

/** The breaks of the college day, below a week's table; they have no column of their own. */
export default function BreakTimes({ periods }: { periods: readonly CollegePeriod[] }) {
  const breaks = periods.filter((period) => period.is_break)
  if (!breaks.length) return null
  return (
    <p className="text-xs text-muted">
      Breaks: {breaks.map((period) => `${period.name}, ${periodTimes(period)}`).join(' · ')}
    </p>
  )
}
