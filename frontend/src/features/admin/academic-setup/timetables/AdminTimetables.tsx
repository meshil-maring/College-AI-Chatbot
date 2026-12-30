import { useBrowserLocation } from '../../../../lib/navigation.ts'
import { useFacultySource } from '../../../faculty/shared/facultySource.ts'
import CollegeDayPage from '../../../timetables/day/CollegeDayPage.tsx'
import TimetableSectionsPage from '../../../timetables/sections/TimetableSectionsPage.tsx'
import SectionTimetablePage from '../../../timetables/week/SectionTimetablePage.tsx'
import { adminTimetablePlace, openSectionId } from './timetableAddress.ts'

/** The shared timetable pages inside Academic Setup: every section, one of them, or the college day. */
export default function AdminTimetables({ page }: { page: 'timetables' | 'college-day' }) {
  const source = useFacultySource()
  const { pathname, search } = useBrowserLocation()
  if (!source) return <p role="status">Timetables are unavailable for this account.</p>
  const place = adminTimetablePlace(pathname)
  if (page === 'college-day') return <CollegeDayPage key={source.scope} source={source} place={place} />
  const sectionId = openSectionId(search)
  if (!sectionId) return <TimetableSectionsPage key={source.scope} source={source} place={place} />
  return (
    <SectionTimetablePage key={`${source.scope}:${sectionId}`} source={source} place={place} sectionId={sectionId} />
  )
}
