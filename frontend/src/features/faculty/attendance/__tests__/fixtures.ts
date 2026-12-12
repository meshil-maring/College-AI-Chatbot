import type {
  AttendanceMark,
  AttendanceSaved,
  ClassRegister,
  MarkedClass,
  MarkedClassDetails,
  MarkedStudent,
  RegisterStudent,
} from '../../../../types/attendance.ts'
import { student, subjectClass, TENANT } from '../../classes/__tests__/fixtures.ts'

export const SESSION = '60000000-0000-4000-8000-00000000000a'
export const TODAY = '2026-12-12'
export const SOURCE = { scope: 'scope-1', institutionId: TENANT, token: 'jwt' }

/** A class the viewer teaches, with a week to mark and correct it. */
const VIEW = {
  ...subjectClass(),
  institution_id: TENANT,
  is_teacher: true,
  is_in_charge: false,
  is_head: false,
  today: TODAY,
  editable_from: '2026-12-05',
  editable_until: TODAY,
  teacher_days: 7,
  minimum_percent: 75,
}

/** What the server says to a Class In-Charge, who only reads. */
export const READS_ONLY = { is_teacher: false, is_in_charge: true, editable_from: null, editable_until: null }

export function registerStudent(name: string, changes: Partial<RegisterStudent> = {}): RegisterStudent {
  const { email: _email, ...person } = student(name)
  return { ...person, joined_on: '2026-08-05', held_count: 4, attended_count: 4, is_low: false, ...changes }
}

export function heldClass(changes: Partial<MarkedClass> = {}): MarkedClass {
  return {
    session_id: SESSION,
    held_on: TODAY,
    class_number: 1,
    classes_that_day: 1,
    version: 1,
    counts: { present: 2, absent: 1, late: 0, on_duty: 0 },
    marked_by_name: 'Tina Teacher',
    marked_at: '2026-12-12T09:30:00Z',
    changed_by_name: null,
    changed_at: null,
    can_change: true,
    ...changes,
  }
}

/** Asha and Bina take the class; Chitra has not finished Semester Registration. */
export function register(changes: Partial<ClassRegister> = {}): ClassRegister {
  return {
    ...VIEW,
    sessions: [],
    students: [
      registerStudent('Asha Rao'),
      registerStudent('Bina Das', { attended_count: 2, is_low: true }),
      registerStudent('Chitra Sen', { is_registered: false, joined_on: null, held_count: 0, attended_count: 0 }),
    ],
    ...changes,
  }
}

export function markedStudent(
  name: string,
  mark: AttendanceMark | null,
  changes: Partial<MarkedStudent> = {},
): MarkedStudent {
  const { email: _email, student_status: _status, is_registered: _registered, ...person } = student(name)
  return { ...person, mark, joined_on: '2026-08-05', in_class: true, ...changes }
}

export function markedClass(changes: Partial<MarkedClassDetails> = {}): MarkedClassDetails {
  return {
    ...VIEW,
    ...heldClass(),
    students: [markedStudent('Asha Rao', 'present'), markedStudent('Bina Das', 'absent')],
    changes: [],
    ...changes,
  }
}

export function saved(changes: Partial<AttendanceSaved> = {}): AttendanceSaved {
  return { institution_id: TENANT, session_id: SESSION, version: 1, changed_count: 2, ...changes }
}
