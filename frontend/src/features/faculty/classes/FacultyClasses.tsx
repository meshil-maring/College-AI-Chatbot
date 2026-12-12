import { useBrowserLocation } from '../../../lib/navigation.ts'
import MarkClassPage from '../attendance/mark/MarkClassPage.tsx'
import MarkedClassPage from '../attendance/marked/MarkedClassPage.tsx'
import ClassRegisterPage from '../attendance/register/ClassRegisterPage.tsx'
import { useFacultySource } from '../shared/facultySource.ts'
import ClassPage from './ClassPage.tsx'
import { resolveClassRoute } from './classRoutes.ts'
import ClassSectionPage from './ClassSectionPage.tsx'
import MyClassesPage from './MyClassesPage.tsx'

/** My Classes for the signed-in Faculty member: the list, a section, or a class and its attendance. */
export default function FacultyClasses() {
  const source = useFacultySource()
  const { pathname } = useBrowserLocation()
  if (!source) return <p role="status">Your classes are unavailable for this account.</p>
  // A key per identity and record keeps searches and open lists from carrying over.
  const route = resolveClassRoute(pathname) ?? { page: 'list' }
  if (route.page === 'list') return <MyClassesPage key={source.scope} source={source} />
  const key = `${source.scope}:${route.id}`
  if (route.page === 'section') return <ClassSectionPage key={key} source={source} sectionId={route.id} />
  if (route.page === 'attendance') return <ClassRegisterPage key={key} source={source} offeringId={route.id} />
  if (route.page === 'mark') return <MarkClassPage key={key} source={source} offeringId={route.id} />
  if (route.page === 'marked') {
    const { id, sessionId } = route
    return <MarkedClassPage key={`${key}:${sessionId}`} source={source} offeringId={id} sessionId={sessionId} />
  }
  return <ClassPage key={key} source={source} offeringId={route.id} />
}
