import { queryOptions } from '@tanstack/react-query'
import { NAVIGATION_QUERY_POLICY } from '../../../lib/queryClient.ts'
import { getAssessment, getClassMarks } from '../../../services/academics/classMarksApi.ts'
import { myClassesKey } from '../classes/classQueries.ts'
import { verified, type FacultySource } from '../shared/facultySource.ts'

const REFUSAL = 'Marks are unavailable for this institution.'

/** Under My Classes, so a student's move to another section refreshes these lists as well. */
export const marksKey = (source: FacultySource, offeringId: string) =>
  [...myClassesKey, source.scope, 'marks', offeringId] as const

export function classMarksOptions(source: FacultySource, offeringId: string) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: [...marksKey(source, offeringId), 'overview'],
    queryFn: async ({ signal }) => verified(await getClassMarks(source.token, offeringId, signal), source, REFUSAL),
  })
}

export function assessmentOptions(source: FacultySource, offeringId: string, assessmentId: string) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: [...marksKey(source, offeringId), 'assessment', assessmentId],
    queryFn: async ({ signal }) =>
      verified(await getAssessment(source.token, offeringId, assessmentId, signal), source, REFUSAL),
  })
}
