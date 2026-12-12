import { useBrowserLocation } from '../../../lib/navigation.ts'
import { useFacultySource } from '../shared/facultySource.ts'
import ClassPage from './ClassPage.tsx'
import { resolveClassRoute } from './classRoutes.ts'
import ClassSectionPage from './ClassSectionPage.tsx'
import MyClassesPage from './MyClassesPage.tsx'

/** My Classes for the signed-in Faculty member: the list, one class or one section. */
export default function FacultyClasses() {
  const source = useFacultySource()
  const { pathname } = useBrowserLocation()
  if (!source) return <p role="status">Your classes are unavailable for this account.</p>
  // A key per identity and record keeps searches and open lists from carrying over.
  const route = resolveClassRoute(pathname)
  if (route?.page === 'class') {
    return <ClassPage key={`${source.scope}:${route.id}`} source={source} offeringId={route.id} />
  }
  if (route?.page === 'section') {
    return <ClassSectionPage key={`${source.scope}:${route.id}`} source={source} sectionId={route.id} />
  }
  return <MyClassesPage key={source.scope} source={source} />
}
