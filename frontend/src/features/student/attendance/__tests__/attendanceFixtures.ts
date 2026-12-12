import type { MyAttendance, MySubjectAttendance, StudentSubject } from '../../../../types/attendance.ts'

export const TENANT = 'tenant-1'

export function subject(name: string, changes: Partial<StudentSubject> = {}): StudentSubject {
  return {
    academic_offering_id: `offering-${name}`,
    academic_section_id: 'section-a',
    subject_code: name.slice(0, 3).toUpperCase(),
    subject_name: name,
    section_name: 'Section A',
    batch_name: 'CSE 2026',
    program_name: 'B.Tech CSE',
    semester_name: 'Semester 3',
    term_name: 'Odd Term',
    academic_year_name: '2026-27',
    term_starts_on: '2026-08-01',
    term_ends_on: '2027-01-29',
    period: 'current',
    is_enrolled: true,
    held_count: 4,
    attended_count: 4,
    is_low: false,
    ...changes,
  }
}

export const LOW = { held_count: 6, attended_count: 3, is_low: true }
export const NOT_HELD = { held_count: 0, attended_count: 0 }
export const EARLIER = {
  semester_name: 'Semester 2',
  term_name: 'Even Term',
  academic_year_name: '2025-26',
  term_starts_on: '2026-01-05',
  term_ends_on: '2026-06-30',
  period: 'earlier',
} as const
export const UPCOMING = {
  ...NOT_HELD,
  semester_name: 'Semester 4',
  term_name: 'Even Term',
  term_starts_on: '2027-02-01',
  period: 'upcoming',
} as const

export function myAttendance(subjects: StudentSubject[], changes: Partial<MyAttendance> = {}): MyAttendance {
  return { institution_id: TENANT, teacher_days: 7, minimum_percent: 75, subjects, ...changes }
}

export function ownMarks(name: string, changes: Partial<MySubjectAttendance> = {}): MySubjectAttendance {
  return {
    ...subject(name),
    institution_id: TENANT,
    teacher_days: 7,
    minimum_percent: 75,
    classes: [
      { session_id: 'c3', held_on: '2026-12-12', class_number: 2, classes_that_day: 2, mark: 'late' },
      { session_id: 'c2', held_on: '2026-12-12', class_number: 1, classes_that_day: 2, mark: 'absent' },
      { session_id: 'c1', held_on: '2026-12-10', class_number: 1, classes_that_day: 1, mark: 'on_duty' },
    ],
    ...changes,
  }
}
