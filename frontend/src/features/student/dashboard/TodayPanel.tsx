/** Today's classes from the published timetable, from the same read as the My Timetable page. */

import { CalendarDays } from 'lucide-react'
import type { OwnTimetable } from '../../../types/timetable/ownTimetable.ts'
import TodayClasses from '../../timetables/own/TodayClasses.tsx'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import { ReadState } from './DashboardStates.tsx'
import type { DashboardRead } from './useDashboardData.ts'

export default function TodayPanel({
  week,
  onViewWeek,
}: {
  week: DashboardRead<OwnTimetable>
  onViewWeek: () => void
}) {
  return (
    <DashboardPanel
      icon={CalendarDays}
      title="Today’s Classes"
      headingId="dashboard-today"
      action={week.status === 'unavailable' ? undefined : <ViewAllButton label="View week" onClick={onViewWeek} />}
    >
      <ReadState
        read={week}
        loadingLabel="Loading today’s classes…"
        errorMessage="Unable to load your timetable."
        unavailableMessage="Your timetable is unavailable for this account."
      >
        {(data) => (data ? <TodayClasses week={data} viewer="student" /> : null)}
      </ReadState>
    </DashboardPanel>
  )
}
