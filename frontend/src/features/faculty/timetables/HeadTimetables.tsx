import { useBrowserLocation } from '../../../lib/navigation.ts'
import CollegeDayPage from '../../timetables/day/CollegeDayPage.tsx'
import TimetableSectionsPage from '../../timetables/sections/TimetableSectionsPage.tsx'
import SectionTimetablePage from '../../timetables/week/SectionTimetablePage.tsx'
import { useFacultySource } from '../shared/facultySource.ts'
import { headTimetablePlace, resolveTimetableRoute } from './timetableRoutes.ts'

/** The shared timetable pages for a Head of Department, who makes those of their own sections. */
export default function HeadTimetables() {
  const source = useFacultySource()
  const { pathname } = useBrowserLocation()
  if (!source) return <p role="status">Timetables are unavailable for this account.</p>
  const shared = { source, place: headTimetablePlace }
  const route = resolveTimetableRoute(pathname) ?? { page: 'sections' }
  if (route.page === 'college-day') return <CollegeDayPage key={source.scope} {...shared} />
  if (route.page === 'section')
    return <SectionTimetablePage key={`${source.scope}:${route.id}`} {...shared} sectionId={route.id} />
  return <TimetableSectionsPage key={source.scope} {...shared} />
}
