import { queryOptions } from '@tanstack/react-query'
import { NAVIGATION_QUERY_POLICY } from '../../../lib/queryClient.ts'
import { getMyTimetable } from '../../../services/academics/myTimetableApi.ts'
import { isFromAnotherDay } from '../../timetables/own/ownWeek.ts'
import { verified, type StudentSource } from '../shared/useStudentSource.ts'

export const myTimetableKey = (identity: string) => ['academics', identity, 'own-timetable'] as const

/** The student's classes in the week of a day, or this week. The dashboard and the page share this week. */
export function myTimetableOptions(source: StudentSource, day: string | null) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    refetchOnWindowFocus: isFromAnotherDay,
    queryKey: [...myTimetableKey(source.identity), day ?? 'this-week'],
    queryFn: async ({ signal }) =>
      verified(
        await getMyTimetable(source.token, day, signal),
        source,
        'Your timetable is unavailable for this institution.',
      ),
  })
}
