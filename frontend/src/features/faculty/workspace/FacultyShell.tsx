import {
  ArrowLeftRight,
  Bell,
  BookOpen,
  BookOpenCheck,
  Bot,
  CalendarClock,
  CalendarDays,
  LayoutDashboard,
  Presentation,
  Shuffle,
  UserCircle,
  type LucideIcon,
} from 'lucide-react'
import { useAuth } from '../../auth/session/AuthProvider.tsx'
import ChatShell from '../../chat/ChatShell.tsx'
import LearningResourcesPage from '../../learning-resources/LearningResourcesPage.tsx'
import TransferReviewPage, { transferReviewIdentity } from '../../transfers/review/TransferReviewPage.tsx'
import { useTransferReviewAccess } from '../../transfers/review/useTransferReviews.ts'
import DirectTransferPage from '../../transfers/direct/DirectTransferPage.tsx'
import TeachingAssignmentsPage from '../../teaching/TeachingAssignmentsPage.tsx'
import WorkspaceFrame from '../../workspace/WorkspaceFrame.tsx'
import WorkspacePageHeader from '../../workspace/WorkspacePageHeader.tsx'
import FacultyClasses from '../classes/FacultyClasses.tsx'
import FacultyDashboard from '../dashboard/FacultyDashboard.tsx'
import FacultyNotices from '../notices/FacultyNotices.tsx'
import FacultyProfile from '../profile/FacultyProfile.tsx'
import HeadTimetables from '../timetables/HeadTimetables.tsx'
import MyTimetable from '../timetables/MyTimetable.tsx'
import { buildFacultyNavigation, FACULTY_VIEW_HEADINGS, type FacultyView } from './facultyNavigation.ts'
import { FACULTY_PATHS, resolveFacultyRoute } from './facultyRoutes.ts'
import { navigateTo, useBrowserLocation } from '../../../lib/navigation.ts'

const icons: Record<FacultyView, LucideIcon> = {
  dashboard: LayoutDashboard,
  profile: UserCircle,
  classes: Presentation,
  'my-timetable': CalendarDays,
  notices: Bell,
  resources: BookOpen,
  transfers: ArrowLeftRight,
  'transfer-new': Shuffle,
  teaching: BookOpenCheck,
  timetables: CalendarClock,
  assistant: Bot,
}
/** Views whose heading comes from the shell; every other page renders its own. */
const SHELL_HEADING: readonly FacultyView[] = ['transfers', 'transfer-new', 'teaching']

export default function FacultyShell() {
  const { user, role, logout, accessToken, sessionGeneration } = useAuth()
  const { pathname } = useBrowserLocation()
  const canReviewTransfers = useTransferReviewAccess(
    transferReviewIdentity(sessionGeneration, user?.user_id ?? '', user?.institution_id ?? '', role),
    role === 'faculty' ? (user?.institution_id ?? null) : null,
    accessToken,
  )
  const navigation = buildFacultyNavigation(role, user?.effective_permissions, canReviewTransfers)
  const route = resolveFacultyRoute(pathname)
  const can = (key: FacultyView) => navigation.some((item) => item.key === key)
  const view = route && can(route.view) ? route.view : navigation[0]?.key
  const navigate = (next: FacultyView) => navigateTo(FACULTY_PATHS[next])
  if (!user || role !== 'faculty') return <main role="status">Faculty access is unavailable.</main>
  return (
    <WorkspaceFrame<FacultyView>
      navigation={navigation}
      currentView={view ?? 'dashboard'}
      icons={icons}
      onNavigate={navigate}
      panelLabel="Faculty Portal"
      navigationLabel="Faculty navigation"
      identityLabel={user.email?.trim() || 'Faculty'}
      identityRole="Faculty"
      onLogout={logout}
      onProfile={can('profile') ? () => navigate('profile') : undefined}
      onNotices={can('notices') ? () => navigate('notices') : undefined}
    >
      {view ? (
        <>
          {SHELL_HEADING.includes(view) && (
            <WorkspacePageHeader
              title={FACULTY_VIEW_HEADINGS[view]}
              description="Your faculty workspace and institution information."
            />
          )}
          {view === 'dashboard' && <FacultyDashboard navigation={navigation} onNavigate={navigate} />}
          {view === 'profile' && <FacultyProfile />}
          {view === 'classes' && <FacultyClasses />}
          {view === 'my-timetable' && <MyTimetable />}
          {view === 'notices' && <FacultyNotices />}
          {view === 'resources' && <LearningResourcesPage />}
          {view === 'transfers' && <TransferReviewPage />}
          {view === 'transfer-new' && <DirectTransferPage />}
          {view === 'teaching' && accessToken && <TeachingAssignmentsPage accessToken={accessToken} />}
          {view === 'timetables' && <HeadTimetables />}
          {view === 'assistant' && (
            <section aria-label="AI Assistant">
              <ChatShell />
            </section>
          )}
        </>
      ) : (
        <p role="status">Your account has no available faculty views.</p>
      )}
    </WorkspaceFrame>
  )
}
