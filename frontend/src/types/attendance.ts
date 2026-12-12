/** Class attendance: a Faculty member's register of a class, and a student's own record. */

import type { ClassSectionLabel, ClassStudent, SubjectClass } from './faculty/myClasses.ts'

export type AttendanceMark = 'present' | 'absent' | 'late' | 'on_duty'

/** A student's share of the classes they were marked in. The server counts it. */
export interface AttendanceCount {
  held_count: number
  attended_count: number
  /** Below the minimum, and worth pointing out. */
  is_low: boolean
}

/** One class held: its day, and which class of that day it was. */
export interface ClassHeld {
  session_id: string
  held_on: string
  class_number: number
  classes_that_day: number
}

export interface MarkedClass extends ClassHeld {
  /** Goes up with every change; sent back so nobody saves over a change they have not seen. */
  version: number
  counts: Record<AttendanceMark, number>
  marked_by_name: string
  marked_at: string
  changed_by_name: string | null
  changed_at: string | null
  /** Whether the viewer may still correct or remove it. */
  can_change: boolean
}

/** The class, the viewer's part in it and the rules that apply. */
export interface AttendanceClass extends SubjectClass {
  institution_id: string
  is_teacher: boolean
  is_in_charge: boolean
  is_head: boolean
  today: string
  /** First and last day the viewer may add a class for; both null when they only read. */
  editable_from: string | null
  editable_until: string | null
  /** How many days a teacher may add or correct a class; a Head of Department always may. */
  teacher_days: number
  minimum_percent: number
}

export interface RegisterStudent extends Omit<ClassStudent, 'email'>, AttendanceCount {
  /** The day they joined the class; null when they do not take it now. */
  joined_on: string | null
}

export interface ClassRegister extends AttendanceClass {
  /** Newest first. */
  sessions: MarkedClass[]
  students: RegisterStudent[]
}

export interface MarkedStudent {
  student_id: string
  name: string
  register_number: string | null
  university_roll_number: string | null
  /** Null when they have no mark in this class. */
  mark: AttendanceMark | null
  joined_on: string | null
  /** False when they no longer take this class. */
  in_class: boolean
}

/** One correction; a null mark is no mark. */
export interface MarkChange extends Pick<MarkedStudent, 'student_id' | 'name' | 'register_number'> {
  change_id: string
  changed_at: string
  changed_by_name: string
  changed_as: 'teacher' | 'head'
  mark_before: AttendanceMark | null
  mark_after: AttendanceMark | null
}

export interface MarkedClassDetails extends AttendanceClass, MarkedClass {
  students: MarkedStudent[]
  changes: MarkChange[]
}

export interface ClassMarks {
  held_on: string
  class_number: number
  marks: Record<string, AttendanceMark>
}

export interface ClassMarkCorrections {
  version: number
  /** Only what changes. Null takes a mark back from someone who joined after the class. */
  marks: Record<string, AttendanceMark | null>
}

export interface AttendanceSaved {
  institution_id: string
  session_id: string
  version: number
  changed_count: number
}

/** A subject of the signed-in student, with their own classes counted. */
export interface StudentSubject extends Omit<ClassSectionLabel, 'class_in_charge_name'>, AttendanceCount {
  academic_offering_id: string
  subject_code: string
  subject_name: string
  /** False for a subject left behind by moving to another section. */
  is_enrolled: boolean
}

interface AttendanceRules {
  institution_id: string
  teacher_days: number
  minimum_percent: number
}

export interface MyAttendance extends AttendanceRules {
  /** Newest term first. */
  subjects: StudentSubject[]
}

export interface MySubjectAttendance extends AttendanceRules, StudentSubject {
  /** Newest first. */
  classes: (ClassHeld & { mark: AttendanceMark })[]
}
