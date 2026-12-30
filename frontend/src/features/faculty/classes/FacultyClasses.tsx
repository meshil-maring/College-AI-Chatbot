import { useBrowserLocation } from '../../../lib/navigation.ts'
import MarkClassPage from '../attendance/mark/MarkClassPage.tsx'
import MarkedClassPage from '../attendance/marked/MarkedClassPage.tsx'
import ClassRegisterPage from '../attendance/register/ClassRegisterPage.tsx'
import NewAssessmentPage from '../marks/details/NewAssessmentPage.tsx'
import AssessmentPage from '../marks/entry/AssessmentPage.tsx'
import ClassMarksPage from '../marks/overview/ClassMarksPage.tsx'
import { useFacultySource } from '../shared/facultySource.ts'
import SectionTimetablePage from '../../timetables/week/SectionTimetablePage.tsx'
import { headTimetablePlace } from '../timetables/timetableRoutes.ts'
import ClassPage from './ClassPage.tsx'
import { classSectionPath, resolveClassRoute } from './classRoutes.ts'
import ClassSectionPage from './ClassSectionPage.tsx'
import MyClassesPage from './MyClassesPage.tsx'

/** My Classes for the signed-in Faculty member: the list, a section, or a class with its attendance and marks. */
export default function FacultyClasses() {
  const source = useFacultySource()
  const { pathname } = useBrowserLocation()
  if (!source) return <p role="status">Your classes are unavailable for this account.</p>
  // A key per identity and record keeps searches and open lists from carrying over.
  const route = resolveClassRoute(pathname) ?? { page: 'list' }
  if (route.page === 'list') return <MyClassesPage key={source.scope} source={source} />
  const key = `${source.scope}:${route.id}`
  if (route.page === 'section') return <ClassSectionPage key={key} source={source} sectionId={route.id} />
  if (route.page === 'section-timetable') {
    const back = { href: classSectionPath(route.id), label: 'Section' }
    return (
      <SectionTimetablePage key={key} source={source} place={headTimetablePlace} sectionId={route.id} back={back} />
    )
  }
  if (route.page === 'attendance') return <ClassRegisterPage key={key} source={source} offeringId={route.id} />
  if (route.page === 'mark') return <MarkClassPage key={key} source={source} offeringId={route.id} />
  if (route.page === 'marked') {
    const { id, sessionId } = route
    return <MarkedClassPage key={`${key}:${sessionId}`} source={source} offeringId={id} sessionId={sessionId} />
  }
  if (route.page === 'marks') return <ClassMarksPage key={key} source={source} offeringId={route.id} />
  if (route.page === 'new-assessment') return <NewAssessmentPage key={key} source={source} offeringId={route.id} />
  if (route.page === 'assessment') {
    const { id, assessmentId } = route
    return <AssessmentPage key={`${key}:${assessmentId}`} source={source} offeringId={id} assessmentId={assessmentId} />
  }
  return <ClassPage key={key} source={source} offeringId={route.id} />
}
