import type {
  AssessedStudent,
  Assessment,
  AssessmentRecord,
  ClassMarksOverview,
  Mark,
  MarksClass,
  MarksSaved,
  ScoreChange,
  StudentTotal,
} from '../../../../types/faculty/classMarks.ts'
import { student, subjectClass, TENANT } from '../../classes/__tests__/fixtures.ts'

export const ASSESSMENT = '70000000-0000-4000-8000-00000000000a'
export const TODAY = '2026-12-12'
export const SOURCE = { scope: 'scope-1', institutionId: TENANT, token: 'jwt' }

/** A class the viewer teaches. */
export const VIEW: MarksClass = {
  ...subjectClass(),
  institution_id: TENANT,
  is_teacher: true,
  is_in_charge: false,
  is_head: false,
  today: TODAY,
  held_from: '2026-08-01',
  held_until: TODAY,
  teacher_days: 7,
}

/** What the server says to a Class In-Charge, who only reads. */
export const READS_ONLY = { is_teacher: false, is_in_charge: true, can_change: false }

/** A draft test out of 20, pass mark 8. */
export function assessment(changes: Partial<Assessment> = {}): Assessment {
  return {
    assessment_id: ASSESSMENT,
    name: 'Test 1',
    kind: 'test',
    held_on: '2026-12-10',
    maximum: 20,
    pass_mark: 8,
    version: 1,
    created_by_name: 'Tina Teacher',
    created_at: '2026-12-10T09:30:00Z',
    changed_by_name: null,
    changed_at: null,
    published_by_name: null,
    published_at: null,
    teacher_until: null,
    can_change: true,
    scored_count: 0,
    absent_count: 0,
    below_pass_count: 0,
    missing_count: 2,
    average: null,
    ...changes,
  }
}

export const PUBLISHED: Partial<Assessment> = {
  version: 3,
  published_by_name: 'Tina Teacher',
  published_at: '2026-12-11T09:30:00Z',
  teacher_until: '2026-12-18',
  scored_count: 1,
  absent_count: 1,
  below_pass_count: 1,
  missing_count: 0,
  average: 17.5,
}

export function assessed(name: string, mark: Mark, changes: Partial<AssessedStudent> = {}): AssessedStudent {
  const { email: _email, student_status: _status, is_registered: _registered, ...person } = student(name)
  return { ...person, mark, is_below_pass: false, joined_on: '2026-08-05', in_class: true, ...changes }
}

/** Asha and Bina, both without a mark. */
export function record(changes: Partial<AssessmentRecord> = {}): AssessmentRecord {
  return {
    ...VIEW,
    ...assessment(),
    students: [assessed('Asha Rao', null), assessed('Bina Das', null)],
    changes: [],
    ...changes,
  }
}

/** The same test once published: Asha has 17.5 and Bina was absent. */
export const published = (changes: Partial<AssessmentRecord> = {}) =>
  record({ ...PUBLISHED, students: [assessed('Asha Rao', 17.5), assessed('Bina Das', 'absent')], ...changes })

export function correction(changes: Partial<ScoreChange> = {}): ScoreChange {
  return {
    change_id: 'change-1',
    student_id: 'student-asha',
    name: 'Asha Rao',
    register_number: 'REG-ASHA',
    changed_at: '2026-12-12T09:30:00Z',
    changed_by_name: 'Tina Teacher',
    changed_as: 'teacher',
    mark_before: 16,
    mark_after: 17.5,
    ...changes,
  }
}

export function studentTotal(name: string, changes: Partial<StudentTotal> = {}): StudentTotal {
  const { email: _email, ...person } = student(name)
  return { ...person, marked_count: 1, total: 17.5, total_maximum: 20, ...changes }
}

export function overview(changes: Partial<ClassMarksOverview> = {}): ClassMarksOverview {
  return {
    ...VIEW,
    assessments: [
      assessment({ assessment_id: 'draft-2', name: 'Test 2', held_on: TODAY }),
      assessment({ ...PUBLISHED, name: 'Test 1' }),
    ],
    students: [studentTotal('Asha Rao'), studentTotal('Bina Das', { total: 0 })],
    ...changes,
  }
}

export function saved(changes: Partial<MarksSaved> = {}): MarksSaved {
  return { institution_id: TENANT, assessment_id: ASSESSMENT, version: 2, ...changes }
}
