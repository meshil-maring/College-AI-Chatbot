import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import OwnWeek from '../../timetables/own/OwnWeek.tsx'
import { teachingWeekOptions } from '../../timetables/timetableQueries.ts'
import WorkspacePageHeader from '../../workspace/WorkspacePageHeader.tsx'
import { useFacultySource, type FacultySource } from '../shared/facultySource.ts'

/** The classes the signed-in Faculty member teaches, week by week. */
export default function MyTimetable() {
  const source = useFacultySource()
  if (!source) return <p role="status">Your timetable is unavailable for this account.</p>
  return (
    <>
      <WorkspacePageHeader
        eyebrow="Faculty workspace"
        title="My Timetable"
        description="The classes you teach, week by week. You can mark attendance from today’s classes."
      />
      <TeachingWeek key={source.scope} source={source} />
    </>
  )
}

function TeachingWeek({ source }: { source: FacultySource }) {
  const [asked, setAsked] = useState<string | null>(null)
  const query = useQuery(teachingWeekOptions(source, asked), queryClient)
  return <OwnWeek query={query} asked={asked} onAsk={setAsked} viewer="teacher" />
}
