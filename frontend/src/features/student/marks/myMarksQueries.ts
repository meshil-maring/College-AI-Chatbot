import { queryOptions } from '@tanstack/react-query'
import { NAVIGATION_QUERY_POLICY } from '../../../lib/queryClient.ts'
import { getMyMarks } from '../../../services/academics/myMarksApi.ts'
import { verified, type StudentSource } from '../shared/useStudentSource.ts'

export const myMarksKey = (identity: string) => ['academics', identity, 'own-marks'] as const

/** Every subject with the student's own published marks. The dashboard and the page share it. */
export function myMarksOptions(source: StudentSource) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: myMarksKey(source.identity),
    queryFn: async ({ signal }) =>
      verified(await getMyMarks(source.token, signal), source, 'Marks are unavailable for this institution.'),
  })
}
