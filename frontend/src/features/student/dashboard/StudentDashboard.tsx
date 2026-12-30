/**
 * Student dashboard: a read-only overview composed from existing student
 * APIs. Widgets without a backend API (CGPA, deadlines) are
 * labelled "Coming soon" rather than showing invented data.
 */

import DashboardHeader from '../../workspace/dashboard/DashboardHeader.tsx'
import type { StudentNavItem, StudentView } from '../workspace/studentNavigation.ts'
import DashboardStats from './DashboardStats.tsx'
import LatestMarks from './LatestMarks.tsx'
import OngoingRequests from './OngoingRequests.tsx'
import RecentNotices from './RecentNotices.tsx'
import SubjectAttendance from './SubjectAttendance.tsx'
import TodayPanel from './TodayPanel.tsx'
import UpcomingDeadlines from './UpcomingDeadlines.tsx'
import { useDashboardData } from './useDashboardData.ts'

export default function StudentDashboard({
  navigation,
  onNavigate,
}: {
  navigation: readonly StudentNavItem[]
  onNavigate: (view: StudentView) => void
}) {
  const can = (view: StudentView) => navigation.some((item) => item.key === view)
  const { semester, openTransfers, attendance, marks, week } = useDashboardData(can)
  const term = semester.data
  return (
    <div className="space-y-5">
      <DashboardHeader
        description="Your academic hub for learning, updates and college services."
        term={term ? `${term.program_semester_name} · ${term.term_name}` : null}
      />
      <DashboardStats semester={semester} attendance={attendance} />
      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <div className="space-y-5">
          <TodayPanel week={week} onViewWeek={() => onNavigate('timetable')} />
          <LatestMarks marks={marks} onViewAll={() => onNavigate('marks')} />
        </div>
        <RecentNotices enabled={can('notices')} onViewAll={() => onNavigate('notices')} />
        <div className="space-y-5 lg:col-span-2 xl:col-span-1">
          <UpcomingDeadlines />
          <SubjectAttendance attendance={attendance} onViewAll={() => onNavigate('attendance')} />
          <OngoingRequests requests={openTransfers} onViewAll={() => onNavigate('transfer-requests')} />
        </div>
      </div>
    </div>
  )
}
