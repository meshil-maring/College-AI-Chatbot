import { useId } from 'react'
import { BUTTON_CLASS, DANGER_BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { useWorkspaceDialog } from '../../../workspace/useWorkspaceDialog.ts'

/** Asks before a class stops counting for everyone in it. */
export default function RemoveClassDialog({
  label,
  isSending,
  error,
  onRemove,
  onClose,
}: {
  /** The class, such as "12 Dec 2026, class 2". */
  label: string
  isSending: boolean
  error: string | null
  onRemove: () => void
  onClose: () => void
}) {
  const ref = useWorkspaceDialog('main h1')
  const id = useId()
  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(event) => {
        event.preventDefault()
        if (!isSending) onClose()
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-6 text-content shadow-overlay"
    >
      <h2 id={`${id}-title`}>Remove this class?</h2>
      <p id={`${id}-text`} className="mt-3 text-sm text-muted">
        The class of {label} stops counting for every student in it. Use this when the class was not held, or was marked
        for the wrong day or subject. Its record is kept, but it cannot be brought back here.
      </p>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} disabled={isSending} className={BUTTON_CLASS}>
          Keep it
        </button>
        <button type="button" onClick={onRemove} disabled={isSending} className={DANGER_BUTTON_CLASS}>
          {isSending ? 'Removing…' : 'Remove class'}
        </button>
      </div>
    </dialog>
  )
}
