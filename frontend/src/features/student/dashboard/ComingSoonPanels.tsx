/**
 * Dashboard panels whose student APIs do not exist yet: timetable and
 * deadlines. They show a clear "Coming soon" label instead of placeholder
 * numbers.
 */

import { CalendarDays, Clock } from 'lucide-react'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import { ComingSoon } from './DashboardStates.tsx'

export function TodaySchedule() {
  return (
    <DashboardPanel
      icon={CalendarDays}
      title="Today's Schedule"
      headingId="dashboard-schedule"
      action={<ViewAllButton label="View full schedule" />}
    >
      <ComingSoon message="Your class timetable will appear here once schedules are published." />
    </DashboardPanel>
  )
}

export function UpcomingDeadlines() {
  return (
    <DashboardPanel icon={Clock} title="Upcoming Deadlines" headingId="dashboard-deadlines" action={<ViewAllButton />}>
      <ComingSoon message="Assignment and lab submission deadlines will appear here." />
    </DashboardPanel>
  )
}
