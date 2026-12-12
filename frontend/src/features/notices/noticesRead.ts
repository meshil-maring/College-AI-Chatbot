import type { UseQueryResult } from '@tanstack/react-query'
import type { StudentNoticeList } from '../../types/student.ts'
import type { StudentResourceState } from '../student/shared/useStudentResource.ts'

/** What the notice lists need from a role's own read of the published notices. */
export type NoticesRead = Pick<StudentResourceState<StudentNoticeList>, 'status' | 'data' | 'error' | 'reload'>

/** Describe a query result to the notice lists. */
export function noticesRead(query: UseQueryResult<StudentNoticeList>): NoticesRead {
  return {
    status: query.isError ? 'error' : query.isPending ? 'loading' : 'loaded',
    data: query.data ?? null,
    error: query.error?.message ?? null,
    reload: () => void query.refetch(),
  }
}
