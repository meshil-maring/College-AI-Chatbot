import type { TimetablePlace } from '../../../timetables/timetablePlace.ts'

/** The query parameter that opens one section's timetable. Every other admin page drops it. */
export const SECTION_PARAM = 'timetable'
const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export function openSectionId(search: string) {
  const id = new URLSearchParams(search).get(SECTION_PARAM)
  return id && ID.test(id) ? id.toLowerCase() : null
}

export function adminTimetablePlace(pathname: string): TimetablePlace {
  const address = (academic: string) => `${pathname}?view=academic-setup&academic=${academic}`
  return {
    eyebrow: 'Academic Setup',
    setsCollegeDay: true,
    sections: address('timetables'),
    collegeDay: address('college-day'),
    section: (sectionId) => `${address('timetables')}&${SECTION_PARAM}=${sectionId}`,
  }
}
