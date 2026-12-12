/**
 * Every published notice a role's own read returned (read-only, scoped to the
 * institution server-side). The server sets the limit and the order, pinned
 * first and then newest, so the list never sorts or hides a row.
 */

import { EmptyBlock, ErrorBlock, LoadingBlock } from '../student/shared/SectionState.tsx'
import { formatDate, formatLabel, formatText } from '../student/shared/studentFormat.ts'
import type { NoticesRead } from './noticesRead.ts'

const EMPTY_MESSAGE = 'No recent notices.'
const ERROR_MESSAGE = 'Unable to load notices.'

export default function NoticesPanel({ notices }: { notices: NoticesRead }) {
  if (notices.status === 'loading' || notices.status === 'idle') {
    return <LoadingBlock label="Loading notices…" />
  }
  if (notices.status === 'error') {
    return <ErrorBlock message={notices.error ?? ERROR_MESSAGE} onRetry={notices.reload} />
  }
  const rawItems = notices.data?.items
  const items = Array.isArray(rawItems) ? rawItems : []
  if (items.length === 0) return <EmptyBlock message={EMPTY_MESSAGE} />
  return (
    <ul className="space-y-3">
      {items.map((notice, index) => (
        <li
          key={`${typeof notice?.notice_id === 'string' ? notice.notice_id : 'notice'}-${index}`}
          className="min-w-0 rounded-lg border border-line bg-surface px-3 py-2"
        >
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <p className="min-w-0 flex-1 break-words text-sm font-medium text-content">{formatText(notice?.title)}</p>
            {notice?.is_pinned === true ? (
              <span className="shrink-0 rounded-full border border-warning bg-warning-bg px-2 py-0.5 text-xs text-warning">
                Pinned
              </span>
            ) : null}
          </div>
          <p className="mt-1 break-words text-sm text-muted">{formatText(notice?.content)}</p>
          <p className="mt-1 break-words text-xs text-muted">
            {formatLabel(notice?.category)} · {formatLabel(notice?.priority)} ·{' '}
            {formatDate(typeof notice?.published_at === 'string' ? notice.published_at : null)}
          </p>
        </li>
      ))}
    </ul>
  )
}
