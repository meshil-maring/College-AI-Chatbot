import type { CollegePeriod } from './classTimetables.ts'

/** One week of the classes a member teaches, or a student takes, as published. */

/** Periods that follow each other directly, with the same subject and room, are one class. */
export interface OwnClass {
  academic_offering_id: string
  subject_code: string
  subject_name: string
  section_name: string
  batch_name: string
  room: string | null
  /** Only a part of the section has this class, as when it is split for a practical. */
  for_group: boolean
  period_ids: string[]
  period_names: string[]
  /** College time, as "09:00". */
  starts_at: string
  ends_at: string
  teacher_names: string[]
}

export interface OwnDay {
  day: string
  /** From 1, Monday, to 7. */
  weekday: number
  /** The name of the holiday; a holiday has no classes. */
  holiday: string | null
  is_working_day: boolean
  classes: OwnClass[]
}

export interface OwnTimetable {
  institution_id: string
  time_zone: string
  /** The college's own date, whatever the reader's clock says. */
  today: string
  working_days: number[]
  /** The college's periods as they are now. */
  periods: CollegePeriod[]
  /** Whether a published timetable has classes of theirs on any day of this week. */
  has_timetable: boolean
  /** When one starts after this week. */
  next_starts_on: string | null
  /** Monday to Sunday. */
  days: OwnDay[]
  /** Only for a student: a semester they are placed in still waits for their registration. */
  needs_registration?: boolean
}
