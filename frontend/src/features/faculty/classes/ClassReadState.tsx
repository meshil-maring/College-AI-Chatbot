import type { UseQueryResult } from '@tanstack/react-query'
import { AdminApiError } from '../../../services/admin/http.ts'
import { ErrorBlock, LoadingBlock } from '../../student/shared/SectionState.tsx'

/** Loading, or what went wrong. A refused or missing class cannot be retried. */
export default function ClassReadState({
  query,
  loading,
}: {
  query: Pick<UseQueryResult<unknown>, 'error' | 'refetch'>
  loading: string
}) {
  const { error } = query
  if (!error) return <LoadingBlock label={loading} />
  const refused = error instanceof AdminApiError && (error.status === 403 || error.status === 404)
  return <ErrorBlock message={error.message} onRetry={refused ? undefined : () => void query.refetch()} />
}
