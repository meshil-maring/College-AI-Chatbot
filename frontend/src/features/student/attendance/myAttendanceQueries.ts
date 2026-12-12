import { queryOptions } from '@tanstack/react-query'
import { NAVIGATION_QUERY_POLICY } from '../../../lib/queryClient.ts'
import { getMyAttendance, getMySubjectAttendance } from '../../../services/academics/myAttendanceApi.ts'
import type { StudentSource } from '../shared/useStudentSource.ts'

export const myAttendanceKey = (identity: string) => ['academics', identity, 'own-attendance'] as const

function verified<Result extends { institution_id: string }>(result: Result, { institutionId }: StudentSource) {
  if (result.institution_id !== institutionId) throw new Error('Attendance is unavailable for this institution.')
  return result
}

/** Every subject with the student's own classes counted. The dashboard and the page share it. */
export function myAttendanceOptions(source: StudentSource) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: [...myAttendanceKey(source.identity), 'subjects'],
    queryFn: async ({ signal }) => verified(await getMyAttendance(source.token, signal), source),
  })
}

/** The student's own mark in each class of one subject. */
export function mySubjectAttendanceOptions(source: StudentSource, offeringId: string) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: [...myAttendanceKey(source.identity), 'subject', offeringId],
    queryFn: async ({ signal }) => verified(await getMySubjectAttendance(source.token, offeringId, signal), source),
  })
}
