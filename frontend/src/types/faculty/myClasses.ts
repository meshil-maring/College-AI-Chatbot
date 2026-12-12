/** My Classes: the classes a Faculty member may open, with their students. */

export interface ClassSectionLabel {
  academic_section_id: string
  section_name: string
  batch_name: string
  program_name: string
  /** Program semester, such as Semester 3. */
  semester_name: string
  /** Dated teaching term, such as Odd Term. */
  term_name: string
  academic_year_name: string
  term_starts_on: string
  term_ends_on: string
  /** Where today falls against the dated term. */
  period: 'current' | 'upcoming' | 'earlier'
  class_in_charge_name: string | null
}

export interface ClassCounts {
  registered_count: number
  /** Placed in the section, but semester registration is not finished. */
  not_registered_count: number
}

export interface SubjectClass extends ClassSectionLabel, ClassCounts {
  academic_offering_id: string
  subject_code: string
  subject_name: string
  /** False when students choose this subject from a group. */
  is_required: boolean
  teacher_names: string[]
}

export interface TaughtClass extends SubjectClass {
  /** Pending waits for the subject department's Head; upcoming starts on a later date. */
  status: 'active' | 'upcoming' | 'pending'
  starts_on: string
  planned_end_on: string | null
  can_open: boolean
}

export interface ClassSection extends ClassSectionLabel, ClassCounts {
  is_in_charge: boolean
  is_head: boolean
}

export interface MyClasses {
  institution_id: string
  teaching: TaughtClass[]
  sections: ClassSection[]
  /** A headed department's subjects taught in other departments' sections. */
  department_classes: SubjectClass[]
}

export interface ClassStudent {
  student_id: string
  name: string
  register_number: string | null
  university_roll_number: string | null
  email: string | null
  student_status: 'active' | 'inactive' | 'graduated' | 'withdrawn'
  is_registered: boolean
}

export interface SubjectClassDetails extends SubjectClass {
  institution_id: string
  is_teacher: boolean
  is_in_charge: boolean
  is_head: boolean
  can_open_section: boolean
  students: ClassStudent[]
}

export interface ClassSectionDetails extends ClassSection {
  institution_id: string
  classes: SubjectClass[]
  students: ClassStudent[]
}
