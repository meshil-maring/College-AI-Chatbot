import { memo } from 'react'
import type { AttendanceMark } from '../../../../types/attendance.ts'
import { MARK_LABEL, MARKS } from '../../../attendance/attendanceLabels.ts'
import { CLEAR_OF_BARS } from '../../shared/SaveBar.tsx'

/** A student on the marking sheet. */
export interface SheetStudent {
  student_id: string
  name: string
  register_number: string | null
  university_roll_number: string | null
  mark: AttendanceMark | null
  /** The class cannot be saved without this student's mark. */
  required: boolean
  /** Whether "No mark" may be chosen: only someone who joined after the class may have none. */
  canBeEmpty: boolean
  /** Why this row differs, such as "Joined 9 Dec 2026". */
  note?: string
}

const CHOSEN: Record<AttendanceMark | 'none', string> = {
  present: 'peer-checked:border-success peer-checked:bg-success-bg peer-checked:text-success',
  absent: 'peer-checked:border-danger peer-checked:bg-danger-bg peer-checked:text-danger',
  late: 'peer-checked:border-warning peer-checked:bg-warning-bg peer-checked:text-warning',
  on_duty: 'peer-checked:border-info peer-checked:bg-info-bg peer-checked:text-info',
  none: 'peer-checked:border-content peer-checked:bg-neutral-bg peer-checked:text-content',
}
const CHOICE_CLASS =
  'flex min-h-11 w-full cursor-pointer items-center justify-center rounded-lg border border-control px-1 text-center text-xs font-medium text-muted hover:bg-hover peer-checked:font-bold peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent peer-disabled:cursor-not-allowed peer-disabled:opacity-50 sm:text-sm md:min-h-10 pointer-coarse:min-h-11'

/**
 * One student with a choice for each mark. The choices are real radio buttons, so
 * Tab moves between students and the arrow keys between marks.
 */
function MarkRow({
  student,
  needsMark,
  disabled,
  onMark,
}: {
  student: SheetStudent
  /** Points out a missing mark after someone tried to save. */
  needsMark: boolean
  disabled: boolean
  onMark: (studentId: string, mark: AttendanceMark | null) => void
}) {
  const { student_id: id, mark } = student
  const choices = student.canBeEmpty ? [...MARKS, null] : MARKS
  return (
    <li
      data-student={id}
      className="grid gap-x-6 gap-y-2 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] md:items-center"
    >
      <div className="min-w-0">
        <p id={`student-${id}`} className="text-sm font-medium break-words text-content">
          {student.name}
        </p>
        <p id={`about-${id}`} className="text-xs break-words text-muted">
          {student.register_number ?? student.university_roll_number ?? 'No register number'}
          {student.note ? ` · ${student.note}` : ''}
          {needsMark ? <span className="font-semibold text-danger"> · Needs a mark</span> : null}
        </p>
      </div>
      <div
        role="radiogroup"
        aria-labelledby={`student-${id}`}
        aria-describedby={`about-${id}`}
        aria-required={student.required}
        aria-invalid={needsMark || undefined}
        className="grid grid-cols-[repeat(auto-fit,minmax(3.6rem,1fr))] gap-1"
      >
        {choices.map((choice) => (
          <label key={choice ?? 'none'} className="relative block">
            <input
              type="radio"
              name={`mark-${id}`}
              checked={choice === mark}
              disabled={disabled}
              onChange={() => onMark(id, choice)}
              className={`peer absolute inset-0 size-full opacity-0 ${CLEAR_OF_BARS}`}
            />
            <span className={`${CHOICE_CLASS} ${CHOSEN[choice ?? 'none']}`}>
              {choice ? MARK_LABEL[choice] : 'No mark'}
            </span>
          </label>
        ))}
      </div>
    </li>
  )
}

export default memo(MarkRow)
