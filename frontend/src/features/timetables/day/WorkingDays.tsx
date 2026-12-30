import { ALL_WEEKDAYS, weekdayName } from '../timetableText.ts'

/** The days of the week with classes. A day some timetable still uses stays ticked. */
export default function WorkingDays({
  days,
  used,
  disabled,
  onChange,
}: {
  days: readonly number[]
  used: readonly number[]
  disabled: boolean
  onChange: (days: number[]) => void
}) {
  const kept = days.some((day) => used.includes(day))
  return (
    <fieldset aria-describedby={kept ? 'used-days' : undefined}>
      <legend className="text-sm font-medium text-content">Working days</legend>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        {ALL_WEEKDAYS.map((day) => (
          <label key={day} className="inline-flex min-h-10 items-center gap-2 text-sm text-content">
            <input
              type="checkbox"
              name="working-day"
              checked={days.includes(day)}
              disabled={disabled || (days.includes(day) && used.includes(day))}
              onChange={(event) =>
                onChange(event.target.checked ? [...days, day] : days.filter((value) => value !== day))
              }
              className="size-4 accent-accent"
            />
            {weekdayName(day)}
          </label>
        ))}
      </div>
      {kept ? (
        <p id="used-days" className="mt-1 text-xs text-muted">
          A day that a timetable has classes on cannot be taken away.
        </p>
      ) : null}
    </fieldset>
  )
}
