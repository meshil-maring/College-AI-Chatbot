import { attendancePercent } from './attendanceLabels.ts'
import type { AttendanceCount } from '../../types/attendance.ts'

/**
 * The share attended as a bar, with a line at the minimum. It only repeats the
 * number written beside it, so it is hidden from screen readers.
 */
export default function ShareBar({
  count,
  minimum,
  className = '',
}: {
  count: AttendanceCount
  minimum: number
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative block h-2 rounded-full ${count.is_low ? 'bg-warning-bg' : 'bg-success-bg'} ${className}`}
    >
      <span
        className={`absolute inset-y-0 left-0 rounded-full ${count.is_low ? 'bg-warning' : 'bg-success'}`}
        style={{ width: `${attendancePercent(count) ?? 0}%` }}
      />
      <span className="absolute -inset-y-1 w-0.5 bg-muted" style={{ left: `${minimum}%` }} />
    </span>
  )
}
