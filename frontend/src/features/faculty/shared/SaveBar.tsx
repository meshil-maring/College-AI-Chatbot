import type { ReactNode } from 'react'
import { PRIMARY_BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'

/** For a field above the bar: when it takes focus, it scrolls clear of the bar and of the page's top bar. */
export const CLEAR_OF_BARS = 'scroll-mt-24 scroll-mb-52'

/**
 * Stays in view under a long student list: where the marks stand, what is wrong,
 * and the save button. `data-save-bar` keeps the floating account button away.
 */
export default function SaveBar({
  summary,
  problem,
  label,
  isSending,
  onSave,
  secondary,
}: {
  summary: ReactNode
  problem: string | null
  label: string
  isSending: boolean
  onSave: () => void
  /** Another button beside the save button, such as Publish. */
  secondary?: ReactNode
}) {
  return (
    <div data-save-bar="" className="sticky bottom-0 z-10 rounded-xl border border-line bg-raised p-4">
      {problem ? (
        <p role="alert" className="mb-3 text-sm text-danger">
          {problem}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm tabular-nums text-content">{summary}</p>
        <div className="flex w-full flex-wrap gap-2 sm:w-auto">
          {secondary}
          <button
            type="button"
            onClick={onSave}
            disabled={isSending}
            aria-busy={isSending}
            className={`${PRIMARY_BUTTON_CLASS} flex-1 sm:min-w-44 sm:flex-none`}
          >
            {isSending ? 'Saving…' : label}
          </button>
        </div>
      </div>
    </div>
  )
}
