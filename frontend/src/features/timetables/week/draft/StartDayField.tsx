import type { SectionTimetable } from '../../../../types/timetable/classTimetables.ts'
import { SELECT_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import { startDays } from '../weekModel.ts'
import { START_FIELD } from './draftText.ts'

/** The first day the timetable holds. Until then the one before it stays. */
export default function StartDayField({
  data,
  value,
  isWrong,
  disabled,
  onChange,
}: {
  data: SectionTimetable
  value: string
  isWrong: boolean
  disabled: boolean
  onChange: (day: string) => void
}) {
  const { first, last } = startDays(data)
  return (
    <div>
      <label htmlFor={START_FIELD} className="block text-sm font-medium text-content">
        Start day
      </label>
      <input
        id={START_FIELD}
        type="date"
        min={first}
        max={last}
        value={value}
        disabled={disabled}
        aria-invalid={isWrong || undefined}
        aria-describedby={`${START_FIELD}-help`}
        onChange={(event) => onChange(event.target.value)}
        className={`${SELECT_CLASS} mt-2 w-full sm:w-52`}
      />
      <p id={`${START_FIELD}-help`} className="mt-1 text-xs text-muted">
        The first day this timetable is used, from {formatDay(first)} to {formatDay(last)}. It then repeats every week
        until the term ends or a newer one replaces it.
      </p>
    </div>
  )
}
