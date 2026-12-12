import type {
  ClassSection,
  ClassSectionDetails,
  ClassStudent,
  MyClasses,
  SubjectClass,
  SubjectClassDetails,
  TaughtClass,
} from '../../../../types/faculty/myClasses.ts'

export const TENANT = '30000000-0000-4000-8000-000000000001'
export const OFFERING = '40000000-0000-4000-8000-00000000000a'
export const SECTION = '50000000-0000-4000-8000-00000000000a'

export function section(changes: Partial<ClassSection> = {}): ClassSection {
  return {
    academic_section_id: SECTION,
    section_name: 'Section A',
    batch_name: 'CSE 2026',
    program_name: 'B.Tech CSE',
    semester_name: 'Semester 1',
    term_name: 'Odd Term',
    academic_year_name: '2026-27',
    term_starts_on: '2026-08-01',
    term_ends_on: '2027-01-29',
    period: 'current',
    class_in_charge_name: 'Indira Charge',
    registered_count: 38,
    not_registered_count: 2,
    is_in_charge: false,
    is_head: false,
    ...changes,
  }
}

export function subjectClass(changes: Partial<SubjectClass> = {}): SubjectClass {
  const { is_in_charge: _inCharge, is_head: _head, ...label } = section()
  return {
    ...label,
    academic_offering_id: OFFERING,
    subject_code: 'CS101',
    subject_name: 'Programming',
    is_required: true,
    teacher_names: ['Tina Teacher'],
    ...changes,
  }
}

export function taught(changes: Partial<TaughtClass> = {}): TaughtClass {
  return {
    ...subjectClass(),
    status: 'active',
    starts_on: '2026-08-01',
    planned_end_on: null,
    can_open: true,
    ...changes,
  }
}

export function myClasses(changes: Partial<MyClasses> = {}): MyClasses {
  return { institution_id: TENANT, teaching: [], sections: [], department_classes: [], ...changes }
}

export function student(name: string, changes: Partial<ClassStudent> = {}): ClassStudent {
  const key = name.split(' ')[0].toLowerCase()
  return {
    student_id: `student-${key}`,
    name,
    register_number: `REG-${key.toUpperCase()}`,
    university_roll_number: `ROLL-${key.toUpperCase()}`,
    email: `${key}@college.test`,
    student_status: 'active',
    is_registered: true,
    ...changes,
  }
}

export const STUDENTS = [
  student('Asha Rao'),
  student('Esha Das', { student_status: 'inactive' }),
  student('Chitra Sen', { is_registered: false, university_roll_number: null }),
]

export function classDetails(changes: Partial<SubjectClassDetails> = {}): SubjectClassDetails {
  return {
    ...subjectClass(),
    institution_id: TENANT,
    is_teacher: true,
    is_in_charge: false,
    is_head: false,
    can_open_section: false,
    students: STUDENTS,
    ...changes,
  }
}

export function sectionDetails(changes: Partial<ClassSectionDetails> = {}): ClassSectionDetails {
  return {
    ...section({ is_in_charge: true }),
    institution_id: TENANT,
    classes: [subjectClass()],
    students: STUDENTS,
    ...changes,
  }
}
