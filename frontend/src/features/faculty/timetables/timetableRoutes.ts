import type { TimetablePlace } from '../../timetables/timetablePlace.ts'

/** The member's own classes; the other addresses are a Head's, who makes timetables. */
export const MY_TIMETABLE_PATH = '/faculty/my-timetable'
export const TIMETABLES_PATH = '/faculty/timetables'
const COLLEGE_DAY_PATH = `${TIMETABLES_PATH}/periods`

export type TimetableRoute =
  { readonly page: 'sections' } | { readonly page: 'college-day' } | { readonly page: 'section'; readonly id: string }

/** A Head reads the college day here; only administrators set it. */
export const headTimetablePlace: TimetablePlace = {
  eyebrow: 'Faculty workspace',
  setsCollegeDay: false,
  sections: TIMETABLES_PATH,
  collegeDay: COLLEGE_DAY_PATH,
  section: (sectionId) => `${TIMETABLES_PATH}/${sectionId}`,
}

const SECTION = new RegExp(`^${TIMETABLES_PATH}/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$`, 'i')

/** The department's sections, one of them, or the college day; null for anything else. */
export function resolveTimetableRoute(pathname: string): TimetableRoute | null {
  const path = pathname.replace(/\/+$/, '')
  if (path === TIMETABLES_PATH) return { page: 'sections' }
  if (path === COLLEGE_DAY_PATH) return { page: 'college-day' }
  const section = path.match(SECTION)
  return section ? { page: 'section', id: section[1].toLowerCase() } : null
}
