import type { ClassSectionLabel } from '../../../types/faculty/myClasses.ts'

type TermSubject = Pick<ClassSectionLabel, 'semester_name' | 'term_name' | 'academic_year_name' | 'period'>

export interface SubjectTerm<Subject> {
  /** "Semester 3 · Odd Term 2026-27" */
  title: string
  period: ClassSectionLabel['period']
  subjects: Subject[]
}

/** A term that has not started has nothing to show yet. */
const ORDER = { current: 0, earlier: 1, upcoming: 2 } as const

/**
 * A student's subjects by term, the most useful first: the running term, then
 * earlier ones, newest first as the server sends them, then one still to start.
 */
export function subjectTerms<Subject extends TermSubject>(subjects: readonly Subject[]): SubjectTerm<Subject>[] {
  const terms = new Map<string, SubjectTerm<Subject>>()
  for (const subject of subjects) {
    const title = `${subject.semester_name} · ${subject.term_name} ${subject.academic_year_name}`
    const term = terms.get(title) ?? { title, period: subject.period, subjects: [] }
    term.subjects.push(subject)
    terms.set(title, term)
  }
  return [...terms.values()].sort((first, second) => ORDER[first.period] - ORDER[second.period])
}
