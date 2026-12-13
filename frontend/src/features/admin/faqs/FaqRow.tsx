import type { Faq } from '../../../types/admin.ts'
import type { FaqAction } from './useFaqChanges.ts'

/** The AI Assistant knows an FAQ when both are set; any other one is a draft. */
const isPublished = (faq: Faq) => faq.is_active && faq.is_published

const PROGRESS: Record<FaqAction, string> = {
  publish: 'Publishing…',
  unpublish: 'Unpublishing…',
  delete: 'Deleting…',
}

const NEUTRAL = 'rounded border border-control bg-surface px-2 py-1 text-xs text-muted hover:bg-hover'
const DANGER = 'rounded border border-danger bg-danger-bg px-2 py-1 text-xs text-danger hover:bg-danger-bg'

/** One FAQ with its actions. While it changes, the others wait; a failure is explained here. */
export default function FaqRow({
  faq,
  running,
  error,
  isSaving,
  canEdit,
  onChange,
  onEdit,
}: {
  faq: Faq
  running: FaqAction | null
  error: unknown
  /** Its text is being saved by the form. */
  isSaving: boolean
  /** False while any FAQ is being saved, because there is one form. */
  canEdit: boolean
  onChange: (action: FaqAction) => void
  onEdit: () => void
}) {
  const toggle = isPublished(faq) ? 'unpublish' : 'publish'
  const isBusy = running !== null || isSaving
  // Waiting buttons are dimmed, but not the running one, because it says what is happening.
  const contrast = (isRunning: boolean) => (isRunning ? ' disabled:opacity-100' : '')
  const isToggling = running === 'publish' || running === 'unpublish'
  return (
    <li className="rounded-lg border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1 basis-full sm:basis-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-content break-words">{faq.question}</span>
            {!isPublished(faq) && <span className="rounded bg-raised px-2 py-0.5 text-xs text-muted">draft</span>}
          </div>
          <p className="mt-1 text-xs text-muted line-clamp-2">{faq.answer}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onChange(toggle)}
            className={NEUTRAL + contrast(isToggling)}
          >
            {isToggling ? PROGRESS[running] : toggle === 'publish' ? 'Publish' : 'Unpublish'}
          </button>
          <button type="button" disabled={isBusy || !canEdit} onClick={onEdit} className={NEUTRAL}>
            Edit
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              if (window.confirm('Delete this FAQ?')) onChange('delete')
            }}
            className={DANGER + contrast(running === 'delete')}
          >
            {running === 'delete' ? PROGRESS.delete : 'Delete'}
          </button>
        </div>
      </div>
      {error !== null && (
        <p role="alert" className="mt-3 rounded border border-danger bg-danger-bg px-3 py-2 text-xs text-danger">
          {error instanceof Error ? error.message : 'Failed to update FAQ.'}
        </p>
      )}
    </li>
  )
}
