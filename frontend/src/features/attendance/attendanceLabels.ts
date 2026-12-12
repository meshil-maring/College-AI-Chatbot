import type { AttendanceCount, AttendanceMark, ClassHeld } from '../../types/attendance.ts'
import type { BadgeTone } from '../admin/staff-faculty/StaffFacultyUI.tsx'
import { formatDay } from '../teaching/teachingLabels.ts'

/** The marks in the order they are offered. Late and On duty count as attended; the server counts. */
export const MARKS: readonly AttendanceMark[] = ['present', 'absent', 'late', 'on_duty']

export const MARK_LABEL: Record<AttendanceMark, string> = {
  present: 'Present',
  absent: 'Absent',
  late: 'Late',
  on_duty: 'On duty',
}

export const MARK_TONE: Record<AttendanceMark, BadgeTone> = {
  present: 'success',
  absent: 'danger',
  late: 'warning',
  on_duty: 'info',
}

/**
 * The share attended, with one decimal rounded down: 74.96 reads 74.9, so a
 * student below the minimum never appears to have reached it. Null without classes.
 */
export function attendancePercent({
  attended_count,
  held_count,
}: Pick<AttendanceCount, 'attended_count' | 'held_count'>) {
  return held_count ? Math.floor((attended_count * 1000) / held_count) / 10 : null
}

const plural = (count: number) => (count === 1 ? 'class' : 'classes')

/** "18 of 24 classes" */
export function attendedLabel(count: Pick<AttendanceCount, 'attended_count' | 'held_count'>) {
  return `${count.attended_count} of ${count.held_count} ${plural(count.held_count)}`
}

/** "12 Dec 2026", and which class it was when that day had more than one. */
export function heldLabel(item: Pick<ClassHeld, 'held_on' | 'class_number' | 'classes_that_day'>) {
  return `${formatDay(item.held_on)}${item.classes_that_day > 1 ? `, class ${item.class_number}` : ''}`
}

/** "35 present · 2 absent · 1 late", leaving out marks nobody has. */
export function markCounts(counts: Record<AttendanceMark, number>) {
  const used = MARKS.filter((mark) => counts[mark])
  return used.map((mark) => `${counts[mark]} ${MARK_LABEL[mark].toLowerCase()}`).join(' · ') || 'No marks'
}

export function countMarks(marks: readonly (AttendanceMark | null)[]): Record<AttendanceMark, number> {
  const counts = { present: 0, absent: 0, late: 0, on_duty: 0 }
  for (const mark of marks) if (mark) counts[mark] += 1
  return counts
}

/** Date and time of a recorded change in the reader's own time zone. */
export function formatMoment(value: string) {
  return new Date(value).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}
