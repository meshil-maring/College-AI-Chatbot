import type { MarkedSubject, MyMarks, OwnMark } from '../../../../types/student/myMarks.ts'
import { subject, TENANT } from '../../attendance/__tests__/attendanceFixtures.ts'

export function ownMark(name: string, changes: Partial<OwnMark> = {}): OwnMark {
  return {
    assessment_id: `assessment-${name}`,
    name,
    kind: 'test',
    held_on: '2026-12-10',
    published_at: '2026-12-12T09:30:00Z',
    maximum: 20,
    pass_mark: null,
    mark: 17.5,
    is_below_pass: false,
    ...changes,
  }
}

/** A subject with these marks, added up as the server does. */
export function markedSubject(
  name: string,
  assessments: OwnMark[] = [],
  changes: Partial<MarkedSubject> = {},
): MarkedSubject {
  const { held_count: _held, attended_count: _attended, is_low: _low, ...label } = subject(name)
  return {
    ...label,
    total: assessments.reduce((sum, { mark }) => sum + (mark === 'absent' ? 0 : mark), 0),
    total_maximum: assessments.reduce((sum, { maximum }) => sum + maximum, 0),
    assessments,
    ...changes,
  }
}

export function myMarks(subjects: MarkedSubject[], changes: Partial<MyMarks> = {}): MyMarks {
  return { institution_id: TENANT, teacher_days: 7, subjects, ...changes }
}
