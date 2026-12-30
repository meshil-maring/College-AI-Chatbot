import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import { hasPermission } from '../../auth/access/permissions.ts'
import { useAuth } from '../../auth/session/AuthProvider.tsx'
import OwnWeek from '../../timetables/own/OwnWeek.tsx'
import { useAccessDenial } from '../shared/useAccessDenial.ts'
import { useStudentSource, type StudentSource } from '../shared/useStudentSource.ts'
import { myTimetableOptions } from './myTimetableQueries.ts'

/** The classes of the subjects the signed-in student registered for, week by week. */
export default function TimetablePage() {
  const { user } = useAuth()
  const source = useStudentSource()
  if (!source || !hasPermission(user?.effective_permissions, 'registration.own.read'))
    return <p role="status">Your timetable is unavailable for this account.</p>
  return <OwnTimetable key={source.identity} source={source} />
}

function OwnTimetable({ source }: { source: StudentSource }) {
  const [asked, setAsked] = useState<string | null>(null)
  const query = useQuery(myTimetableOptions(source, asked), queryClient)
  useAccessDenial(query.error)
  return <OwnWeek query={query} asked={asked} onAsk={setAsked} viewer="student" />
}
