import type { ClassSectionLabel } from '../faculty/myClasses.ts'

/** The college day, and the weekly timetable of each class section. Weekdays run from 1, Monday, to 7. */

export interface CollegePeriod {
  period_id: string
  name: string
  /** College time, as "09:00". */
  starts_at: string
  ends_at: string
  is_break: boolean
}

/** The periods and working days every timetable is made on. */
export interface CollegeDay {
  time_zone: string
  /** The college's own date, whatever the reader's clock says. */
  today: string
  /** 0 until an administrator saves the period times. */
  schedule_version: number
  working_days: number[]
  periods: CollegePeriod[]
}

export interface CollegeHoliday {
  holiday_id: string
  name: string
  starts_on: string
  ends_on: string
}

export interface CollegeSchedule extends CollegeDay {
  institution_id: string
  can_change: boolean
  /** Days and periods a timetable still has classes in; they cannot be taken away. */
  used_weekdays: number[]
  used_period_ids: string[]
  holidays: CollegeHoliday[]
}

export interface ScheduleToSave {
  version: number
  time_zone: string
  working_days: number[]
  /** A period that was already there keeps its ID, and so its place in the timetables. */
  periods: (Omit<CollegePeriod, 'period_id'> & { period_id: string | null })[]
}

export type HolidayDetails = Omit<CollegeHoliday, 'holiday_id'>

export interface ListedTimetable extends ClassSectionLabel {
  department_name: string
  has_draft: boolean
  published_from: string | null
  /** Clashes that must be fixed, in published timetables. */
  clash_count: number
}

export interface TimetableSections extends CollegeDay {
  institution_id: string
  is_admin: boolean
  sections: ListedTimetable[]
}

export interface TimetableEntry {
  weekday: number
  period_id: string
  academic_offering_id: string
  room: string | null
  /** Only a part of the section has this class, as when it is split for a practical. */
  for_group: boolean
}

export interface TimetableClash {
  kind: 'unavailable' | 'section' | 'teacher' | 'room' | 'students'
  /** True when it stops publishing; otherwise it is only a warning. */
  blocks: boolean
  weekday: number
  period_id: string
  academic_offering_id: string
  room: string | null
  teacher_name: string | null
  student_count: number | null
  first_day: string | null
  other: {
    academic_offering_id: string
    subject_code: string
    subject_name: string
    section_name: string
    batch_name: string
  } | null
}

export interface Timetable {
  timetable_id: string
  status: 'draft' | 'current' | 'upcoming'
  starts_on: string
  ends_on: string | null
  changed_by_name: string | null
  changed_at: string
  published_by_name: string | null
  published_at: string | null
  entries: TimetableEntry[]
  clashes: TimetableClash[]
}

export interface TimetableSubject {
  academic_offering_id: string
  subject_code: string
  subject_name: string
  /** False when students choose this subject from a group. */
  is_required: boolean
  /** False when the section no longer has it. */
  is_active: boolean
  teacher_names: string[]
}

export interface SectionTimetable extends ClassSectionLabel, CollegeDay {
  institution_id: string
  can_change: boolean
  /** Rises with every change to the section's timetables; 0 before the first. */
  version: number
  /** The published ones by start date, then the draft. */
  timetables: Timetable[]
  subjects: TimetableSubject[]
}

/** What a maker decides: from which day, and which classes in the week. */
export interface TimetableWeek {
  starts_on: string
  entries: TimetableEntry[]
}

export interface TimetableSaved {
  institution_id: string
  timetable_id: string
  version: number
}
