import { queryOptions } from '@tanstack/react-query'
import { NAVIGATION_QUERY_POLICY } from '../../../lib/queryClient.ts'
import { getMemberNotices, getOwnProfile } from '../../../services/members/memberApi.ts'
import { verified, type FacultySource } from './facultySource.ts'

/** The most the server returns; the dashboard shows the first few of the same list. */
const NOTICE_LIMIT = 20

export function ownProfileOptions(source: FacultySource) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: ['faculty', 'own-profile', source.scope] as const,
    queryFn: async ({ signal }) =>
      verified(await getOwnProfile(source.token, signal), source, 'Your profile is unavailable for this institution.'),
  })
}

export function memberNoticesOptions(source: FacultySource) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: ['faculty', 'notices', source.scope] as const,
    queryFn: ({ signal }) => getMemberNotices(source.token, NOTICE_LIMIT, signal),
  })
}
