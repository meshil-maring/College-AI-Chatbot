import type { AttendanceCount, StudentSubject } from '../../../types/attendance.ts'
import type { SubjectTerm } from '../shared/subjectTerms.ts'

export type AttendanceTerm = SubjectTerm<StudentSubject>

/** All classes of a term together. */
export function termCount(term: AttendanceTerm): Pick<AttendanceCount, 'held_count' | 'attended_count'> {
  return {
    held_count: term.subjects.reduce((total, subject) => total + subject.held_count, 0),
    attended_count: term.subjects.reduce((total, subject) => total + subject.attended_count, 0),
  }
}
