/** The administrator's notices: write, edit, publish, unpublish and delete. */

import { useCallback, useEffect, useState } from 'react'
import { useApiQuery } from '../../../hooks/useApiQuery.ts'
import { queryClient } from '../../../lib/queryClient.ts'
import { useAuth } from '../../auth/session/AuthProvider.tsx'
import { deleteNotice, listNotices, updateNotice } from '../../../services/admin/adminApi.ts'
import type { Notice } from '../../../types/admin.ts'
import NoticeForm from './NoticeForm.tsx'
import { notification } from '../../../lib/notifications/notification.ts'

/** Students and faculty see a notice when both are set; any other one is a draft. */
const isPublished = (notice: Notice) => notice.is_active && notice.is_published

export default function NoticeManager() {
  const { accessToken } = useAuth()
  const noticesQuery = useApiQuery<Notice[]>(
    ['admin', 'notices', accessToken],
    () => listNotices(accessToken as string),
    accessToken !== null,
  )
  // Start from cached notices when returning to the page, without a loading flash.
  const [notices, setNotices] = useState<Notice[]>(() => noticesQuery.data ?? [])
  const [isLoading, setIsLoading] = useState(() => noticesQuery.data === undefined)
  // Saves update the cached list, which the effect below copies into the page,
  // so returning to this page never shows an outdated list.
  const updateNotices = useCallback(
    (change: (prev: Notice[]) => Notice[]) =>
      queryClient.setQueryData<Notice[]>(['admin', 'notices', accessToken], (prev) => change(prev ?? [])),
    [accessToken],
  )
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<Notice | null>(null)
  const [isFormOpen, setIsFormOpen] = useState(false)

  useEffect(() => {
    if (noticesQuery.isFetching && noticesQuery.data === undefined) setIsLoading(true)
    if (noticesQuery.data) {
      setNotices(noticesQuery.data)
      setIsLoading(false)
    }
    if (noticesQuery.isError) {
      setError(noticesQuery.error instanceof Error ? noticesQuery.error.message : 'Failed to load notices.')
      setIsLoading(false)
    }
  }, [noticesQuery.data, noticesQuery.error, noticesQuery.isError, noticesQuery.isFetching])

  const handleDelete = useCallback(
    async (id: string) => {
      if (accessToken === null) return
      if (!window.confirm('Delete this notice?')) return
      try {
        await deleteNotice(accessToken, id)
        updateNotices((prev) => prev.filter((n) => n.notice_id !== id))
        notification.success('Notice deleted successfully')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to delete notice.')
      }
    },
    [accessToken],
  )

  const handleTogglePublished = useCallback(
    async (notice: Notice) => {
      if (accessToken === null) return
      setError(null)
      try {
        const updated = await updateNotice(accessToken, notice.notice_id, { is_published: !isPublished(notice) })
        updateNotices((prev) => prev.map((n) => (n.notice_id === updated.notice_id ? updated : n)))
        notification.success(isPublished(updated) ? 'Notice published successfully' : 'Notice unpublished successfully')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update notice.')
      }
    },
    [accessToken],
  )

  if (isLoading) return <div className="text-muted py-8">Loading notices…</div>

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-content text-section">Notices</h2>
        <button
          type="button"
          onClick={() => {
            setEditing(null)
            setIsFormOpen(true)
          }}
          className="rounded-lg bg-accent px-3 py-2 text-sm font-medium text-ink hover:bg-accent-hover focus:outline-none focus:ring-2 focus:ring-accent"
        >
          Add Notice
        </button>
      </div>
      {error !== null && (
        <div role="alert" className="rounded-lg border border-danger bg-danger-bg px-4 py-2 text-sm text-danger">
          {error}
        </div>
      )}
      {isFormOpen && (
        <NoticeForm
          key={editing?.notice_id ?? 'new'}
          initial={editing}
          onClose={() => setIsFormOpen(false)}
          onSaved={(notice) => {
            updateNotices((prev) => {
              const exists = prev.some((n) => n.notice_id === notice.notice_id)
              return exists ? prev.map((n) => (n.notice_id === notice.notice_id ? notice : n)) : [...prev, notice]
            })
            notification.success(editing ? 'Notice updated successfully' : 'Notice created successfully')
            setIsFormOpen(false)
          }}
        />
      )}
      {notices.length === 0 ? (
        <p className="text-sm text-muted">No notices yet.</p>
      ) : (
        <ul className="space-y-2">
          {notices.map((notice) => (
            <li key={notice.notice_id} className="rounded-lg border border-line bg-surface px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1 basis-full sm:basis-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-content break-words">{notice.title}</span>
                    {!isPublished(notice) && (
                      <span className="rounded bg-raised px-2 py-0.5 text-xs text-muted">draft</span>
                    )}
                    {notice.is_pinned && (
                      <span className="rounded bg-warning-bg px-2 py-0.5 text-xs text-warning">pinned</span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-muted line-clamp-2">{notice.content}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleTogglePublished(notice)}
                    className="rounded border border-control bg-surface px-2 py-1 text-xs text-muted hover:bg-hover"
                  >
                    {isPublished(notice) ? 'Unpublish' : 'Publish'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(notice)
                      setIsFormOpen(true)
                    }}
                    className="rounded border border-control bg-surface px-2 py-1 text-xs text-muted hover:bg-hover"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(notice.notice_id)}
                    className="rounded border border-danger bg-danger-bg px-2 py-1 text-xs text-danger hover:bg-danger-bg"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
