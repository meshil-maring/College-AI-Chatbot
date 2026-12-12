import type { AttendanceClass, ClassHeld, MarkedClass } from '../../../types/attendance.ts'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { classPlacement } from '../classes/classLabels.ts'

/** "Programming (CS101) · CSE 2026 · Section A · Semester 1 · Odd Term 2026-27" */
export const attendanceSubject = (item: AttendanceClass) =>
  `${item.subject_name} (${item.subject_code}) · ${classPlacement(item)}`

/** Adds days to a calendar date without a time zone shifting it. */
export function addDays(day: string, count: number) {
  const date = new Date(`${day}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + count)
  return date.toISOString().slice(0, 10)
}

/** What the viewer may do with this class's attendance, in one sentence. */
export function accessNote(item: AttendanceClass) {
  const from = formatDay(item.editable_from)
  const until = formatDay(item.editable_until)
  if (item.is_head)
    return item.editable_from
      ? `As Head of Department you can add a class from ${from} to ${until}, and correct any class of this term.`
      : `You can mark this class from the first day of its term, ${formatDay(item.term_starts_on)}.`
  if (item.is_teacher)
    return item.editable_from
      ? `You can mark a class held from ${from} to ${until}, and correct it for ${item.teacher_days} days after that day. Later, only a Head of Department can.`
      : `You have no day to mark now. The term runs from ${formatDay(item.term_starts_on)} to ${formatDay(item.term_ends_on)}, and you have ${item.teacher_days} days to mark each class.`
  return 'You can see this attendance. Only the subject teacher or a Head of Department can change it.'
}

/** Until when a class can be corrected, or who can still correct it. */
export function changeNote(item: AttendanceClass & ClassHeld & Pick<MarkedClass, 'can_change'>) {
  const lastDay = formatDay(addDays(item.held_on, item.teacher_days))
  if (item.is_head) return 'As Head of Department you can correct this class at any time.'
  if (item.can_change) return `You can correct this class until ${lastDay}. After that, only a Head of Department can.`
  return item.is_teacher
    ? `You could correct this class until ${lastDay}. A Head of Department can still correct it.`
    : 'Only the subject teacher or a Head of Department can change this class.'
}

/** "Aarav Rao, Aditi Iyer and 3 more" */
function someNames(students: readonly { name: string }[]) {
  const named = students.slice(0, 2).map((student) => student.name)
  const more = students.length - named.length
  return more ? `${named.join(', ')} and ${more} more` : named.join(' and ')
}

/** "3 students still need a mark: Aarav Rao, Aditi Iyer and 1 more." */
export function missingMarks(students: readonly { name: string }[]) {
  if (students.length === 1) return `${students[0].name} still needs a mark.`
  return `${students.length} students still need a mark: ${someNames(students)}.`
}

/** Why someone sitting in the class may not be on the sheet. */
export function notListed(students: readonly { name: string }[]) {
  return `${someNames(students)} ${students.length === 1 ? 'is' : 'are'} not listed: their Semester Registration is not finished.`
}
