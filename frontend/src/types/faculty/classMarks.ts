/** The marks of a class: its tests, assignments and practicals, and each student's total. */

import type { ClassStudent, SubjectClass } from './myClasses.ts'

export type AssessmentKind = 'test' | 'assignment' | 'practical'

/** A mark of at most two decimals. An absence counts as 0; null is no mark yet. */
export type Mark = number | 'absent' | null

export interface AssessmentDetails {
  name: string
  kind: AssessmentKind
  held_on: string
  maximum: number
  /** Below it a mark is pointed out; it blocks nothing. */
  pass_mark: number | null
}

export interface Assessment extends AssessmentDetails {
  assessment_id: string
  /** Goes up with every change; sent back so nobody saves over a change they have not seen. */
  version: number
  created_by_name: string
  created_at: string
  changed_by_name: string | null
  changed_at: string | null
  published_by_name: string | null
  /** Null while it is a draft, which students do not see. */
  published_at: string | null
  /** The last day the teacher may correct it; null for a draft. */
  teacher_until: string | null
  /** Whether the viewer may still change it. */
  can_change: boolean
  scored_count: number
  absent_count: number
  below_pass_count: number
  /** Students who had joined by that day and have no mark. */
  missing_count: number
  /** Of the students who took part; null when nobody has a mark. */
  average: number | null
}

/** The class, the viewer's part in it and the rules that apply. */
export interface MarksClass extends SubjectClass {
  institution_id: string
  is_teacher: boolean
  is_in_charge: boolean
  is_head: boolean
  today: string
  /** The days a test may have. */
  held_from: string
  held_until: string
  /** How many days a teacher may correct marks after publishing them. */
  teacher_days: number
}

export interface StudentTotal extends Omit<ClassStudent, 'email'> {
  /** Of the published ones this student has a mark in. */
  marked_count: number
  total: number
  total_maximum: number
}

export interface ClassMarksOverview extends MarksClass {
  /** Newest first. */
  assessments: Assessment[]
  students: StudentTotal[]
}

export interface AssessedStudent {
  student_id: string
  name: string
  register_number: string | null
  university_roll_number: string | null
  mark: Mark
  is_below_pass: boolean
  joined_on: string | null
  /** False when they no longer take this class. */
  in_class: boolean
}

export interface ScoreChange extends Pick<AssessedStudent, 'student_id' | 'name' | 'register_number'> {
  change_id: string
  changed_at: string
  changed_by_name: string
  changed_as: 'teacher' | 'head'
  mark_before: Mark
  mark_after: Mark
}

export interface AssessmentRecord extends MarksClass, Assessment {
  students: AssessedStudent[]
  /** Corrections made after publishing, newest first. */
  changes: ScoreChange[]
}

export interface MarksToSave {
  version: number
  /** Only what changes. Null takes a mark back. */
  marks: Record<string, Mark>
}

export interface MarksSaved {
  institution_id: string
  assessment_id: string
  version: number
}
