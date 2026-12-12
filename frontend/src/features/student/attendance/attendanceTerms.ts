import type { AttendanceCount, StudentSubject } from '../../../types/attendance.ts'

export interface AttendanceTerm {
  /** "Semester 3 · Odd Term 2026-27" */
  title: string
  period: StudentSubject['period']
  subjects: StudentSubject[]
}

/** A term that has not started has no classes to show yet. */
const ORDER = { current: 0, earlier: 1, upcoming: 2 } as const

/**
 * A student's subjects by term, the most useful first: the running term, then
 * earlier ones, newest first as the server sends them, then one still to start.
 */
export function attendanceTerms(subjects: readonly StudentSubject[]): AttendanceTerm[] {
  const terms = new Map<string, AttendanceTerm>()
  for (const subject of subjects) {
    const title = `${subject.semester_name} · ${subject.term_name} ${subject.academic_year_name}`
    const term = terms.get(title) ?? { title, period: subject.period, subjects: [] }
    term.subjects.push(subject)
    terms.set(title, term)
  }
  return [...terms.values()].sort((first, second) => ORDER[first.period] - ORDER[second.period])
}

/** All classes of a term together. */
export function termCount(term: AttendanceTerm): Pick<AttendanceCount, 'held_count' | 'attended_count'> {
  return {
    held_count: term.subjects.reduce((total, subject) => total + subject.held_count, 0),
    attended_count: term.subjects.reduce((total, subject) => total + subject.attended_count, 0),
  }
}
