/** The signed-in student's own published marks. */

import type { AssessmentDetails, Mark } from '../faculty/classMarks.ts'
import type { ClassSectionLabel } from '../faculty/myClasses.ts'

/** One they have no mark in is not listed and does not count. */
export interface OwnMark extends AssessmentDetails {
  assessment_id: string
  published_at: string
  mark: Exclude<Mark, null>
  /** Also true for an absence, which counts as 0. */
  is_below_pass: boolean
}

export interface MarkedSubject extends Omit<ClassSectionLabel, 'class_in_charge_name'> {
  academic_offering_id: string
  subject_code: string
  subject_name: string
  /** False for a subject left behind by moving to another section. */
  is_enrolled: boolean
  /** The sum of these marks, and of what they are out of. */
  total: number
  total_maximum: number
  /** By the day they were held, newest first. */
  assessments: OwnMark[]
}

export interface MyMarks {
  institution_id: string
  /** How many days a teacher may correct a mark after publishing it. */
  teacher_days: number
  /** Newest term first. */
  subjects: MarkedSubject[]
}
