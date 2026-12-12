import { useBrowserLocation } from '../../../lib/navigation.ts'
import { useAuth } from '../../auth/session/AuthProvider.tsx'
import ClassPage from './ClassPage.tsx'
import type { ClassSource } from './classQueries.ts'
import { resolveClassRoute } from './classRoutes.ts'
import ClassSectionPage from './ClassSectionPage.tsx'
import MyClassesPage from './MyClassesPage.tsx'

/** My Classes for the signed-in Faculty member: the list, one class or one section. */
export default function FacultyClasses() {
  const { user, role, accessToken, sessionGeneration } = useAuth()
  const { pathname } = useBrowserLocation()
  if (!user?.institution_id || !accessToken) return <p role="status">Your classes are unavailable for this account.</p>
  const source: ClassSource = {
    scope: JSON.stringify([
      sessionGeneration ?? 0,
      user.user_id,
      user.institution_id,
      role,
      [...(user.effective_permissions ?? [])].sort(),
    ]),
    institutionId: user.institution_id,
    token: accessToken,
  }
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
