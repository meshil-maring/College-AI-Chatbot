import { queryOptions } from '@tanstack/react-query'
import { NAVIGATION_QUERY_POLICY } from '../../../lib/queryClient.ts'
import { getClassRegister, getMarkedClass } from '../../../services/academics/classAttendanceApi.ts'
import { myClassesKey } from '../classes/classQueries.ts'
import { verified, type FacultySource } from '../shared/facultySource.ts'

const REFUSAL = 'Attendance is unavailable for this institution.'

/** Under My Classes, so a student's move to another section refreshes these lists as well. */
export const attendanceKey = (source: FacultySource, offeringId: string) =>
  [...myClassesKey, source.scope, 'attendance', offeringId] as const

export function classRegisterOptions(source: FacultySource, offeringId: string) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: [...attendanceKey(source, offeringId), 'register'],
    queryFn: async ({ signal }) => verified(await getClassRegister(source.token, offeringId, signal), source, REFUSAL),
  })
}

export function markedClassOptions(source: FacultySource, offeringId: string, sessionId: string) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: [...attendanceKey(source, offeringId), 'session', sessionId],
    queryFn: async ({ signal }) =>
      verified(await getMarkedClass(source.token, offeringId, sessionId, signal), source, REFUSAL),
  })
}
