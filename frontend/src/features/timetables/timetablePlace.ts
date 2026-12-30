/**
 * Where the timetable pages are open. Administrators have them in Academic Setup and
 * a Head of Department in the faculty workspace, so each gives the pages its addresses.
 */
export interface TimetablePlace {
  /** The small heading above a page's title. */
  eyebrow: string
  /** Whether the period times are set here, or only read. */
  setsCollegeDay: boolean
  /** Every section, and the period times with the holidays. */
  sections: string
  collegeDay: string
  section: (sectionId: string) => string
}
