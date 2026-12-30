/** Deadlines have no student API yet, so the panel says "Coming soon" instead of showing made-up dates. */

import { Clock } from 'lucide-react'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import { ComingSoon } from './DashboardStates.tsx'

export default function UpcomingDeadlines() {
  return (
    <DashboardPanel icon={Clock} title="Upcoming Deadlines" headingId="dashboard-deadlines" action={<ViewAllButton />}>
      <ComingSoon message="Assignment and lab submission deadlines will appear here." />
    </DashboardPanel>
  )
}
