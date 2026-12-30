import { useMemo } from 'react'
import { SELECT_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'

const INDIA = 'Asia/Kolkata'
/** The browser's list, with the current one even where the browser writes its older name. */
function zones(current: string) {
  const listed = Intl.supportedValuesOf('timeZone').filter((zone) => zone !== 'Asia/Calcutta')
  return [...new Set([INDIA, current, ...listed])].sort()
}

export default function TimeZoneField({
  value,
  disabled,
  onChange,
}: {
  value: string
  disabled: boolean
  onChange: (zone: string) => void
}) {
  const options = useMemo(() => zones(value), [value])
  return (
    <div>
      <label htmlFor="college-time-zone" className="block text-sm font-medium text-content">
        Time zone
      </label>
      <select
        id="college-time-zone"
        value={value}
        disabled={disabled}
        aria-describedby="college-time-zone-help"
        onChange={(event) => onChange(event.target.value)}
        className={`${SELECT_CLASS} mt-2 w-full sm:max-w-xs`}
      >
        {options.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll('_', ' ')}
          </option>
        ))}
      </select>
      <p id="college-time-zone-help" className="mt-1 text-xs text-muted">
        Decides which day is “today” in the timetables. Colleges in India use Asia/Kolkata.
      </p>
    </div>
  )
}
