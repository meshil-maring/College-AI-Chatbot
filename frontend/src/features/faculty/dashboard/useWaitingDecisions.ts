import { useQuery, type UseQueryResult } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import { useAuth } from '../../auth/session/AuthProvider.tsx'
import { teachingListOptions } from '../../teaching/useTeaching.ts'
import { transferReviewIdentity } from '../../transfers/review/TransferReviewPage.tsx'
import { transferReviewsOptions } from '../../transfers/review/useTransferReviews.ts'
import { isOpenTransfer } from '../../transfers/transferLabels.ts'
import type { FacultySource } from '../shared/facultySource.ts'

/** How many requests wait for this Head of Department, by kind. */
export interface WaitingDecisions {
  transfers: UseQueryResult<number>
  teaching: UseQueryResult<number>
}

/**
 * Counts only what the server says this member may decide now. Both reads share
 * their cache entry with the page where the decision is made, so a decision
 * updates the dashboard too. Nothing is requested for anyone who is not a Head.
 */
export function useWaitingDecisions(source: FacultySource, isHead: boolean): WaitingDecisions {
  const { user, role, sessionGeneration } = useAuth()
  const reviewer = transferReviewIdentity(sessionGeneration, user?.user_id ?? '', source.institutionId, role)
  const transfers = useQuery(
    {
      ...transferReviewsOptions(reviewer, source.institutionId, source.token, 'open'),
      enabled: isHead,
      select: (data) => (data.can_decide ? data.requests.filter((item) => isOpenTransfer(item.status)).length : 0),
    },
    queryClient,
  )
  const teaching = useQuery(
    {
      ...teachingListOptions(source.token),
      enabled: isHead,
      select: (data) => data.assignments.filter((item) => item.can_decide).length,
    },
    queryClient,
  )
  return { transfers, teaching }
}
