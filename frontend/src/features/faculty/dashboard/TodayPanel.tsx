/** Today's classes from the published timetables, each one step from marking its attendance. */

import { useQuery } from '@tanstack/react-query'
import { CalendarDays } from 'lucide-react'
import { queryClient } from '../../../lib/queryClient.ts'
import TodayClasses from '../../timetables/own/TodayClasses.tsx'
import { teachingWeekOptions } from '../../timetables/timetableQueries.ts'
import { DashboardPanel, ViewAllButton } from '../../workspace/dashboard/DashboardPanel.tsx'
import ClassReadState from '../classes/ClassReadState.tsx'
import type { FacultySource } from '../shared/facultySource.ts'

export default function TodayPanel({ source, onViewWeek }: { source: FacultySource; onViewWeek: () => void }) {
  const query = useQuery(teachingWeekOptions(source, null), queryClient)
  return (
    <DashboardPanel
      icon={CalendarDays}
      title="Today’s classes"
      headingId="dashboard-today"
      action={<ViewAllButton label="View week" onClick={onViewWeek} />}
    >
      {query.data && !query.isError ? (
        <TodayClasses week={query.data} viewer="teacher" />
      ) : (
        <ClassReadState query={query} loading="Loading today’s classes…" />
      )}
    </DashboardPanel>
  )
}
