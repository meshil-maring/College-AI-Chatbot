import type { CollegePeriod, TimetableEntry, TimetableSubject } from '../../types/timetable/classTimetables.ts'

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
/** Every weekday, as the server numbers them. */
export const ALL_WEEKDAYS = WEEKDAYS.map((_, index) => index + 1)
export const weekdayName = (weekday: number) => WEEKDAYS[weekday - 1]

/** "09:00" as the reader's language writes it, such as 9:00 am. */
export function clockTime(value: string) {
  const [hours, minutes] = value.split(':').map(Number)
  return new Date(Date.UTC(2000, 0, 1, hours, minutes)).toLocaleTimeString(undefined, {
    timeStyle: 'short',
    timeZone: 'UTC',
  })
}

export const periodTimes = (period: Pick<CollegePeriod, 'starts_at' | 'ends_at'>) =>
  `${clockTime(period.starts_at)} to ${clockTime(period.ends_at)}`

export const NO_TEACHER = 'Teacher not assigned yet'
export const teacherText = (subject: Pick<TimetableSubject, 'teacher_names'>) =>
  subject.teacher_names.join(', ') || NO_TEACHER

/** "4 classes a week": a class of two periods counts as two. */
export const classCount = (count: number) => `${count} ${count === 1 ? 'class' : 'classes'} a week`

/** What stands in one period, for a reader who cannot see the table. */
export function classText(entry: TimetableEntry, subject: TimetableSubject | undefined) {
  return [
    subject?.subject_name ?? 'Subject',
    subject && teacherText(subject),
    entry.room && `room ${entry.room}`,
    entry.for_group && 'part of the section',
  ]
    .filter(Boolean)
    .join(', ')
}
