import { useId, type ReactNode } from 'react'
import { BUTTON_CLASS, DANGER_BUTTON_CLASS, PRIMARY_BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { useWorkspaceDialog } from '../../workspace/useWorkspaceDialog.ts'

/** Asks before something that cannot be taken back here, and stays open with the reason if it is refused. */
export default function ConfirmDialog({
  title,
  children,
  confirm,
  sending,
  cancel,
  isDanger = false,
  isSending,
  error,
  onConfirm,
  onClose,
}: {
  title: string
  /** What happens, in a sentence or two. */
  children: ReactNode
  /** The button that does it, such as "Remove class", and what it says meanwhile. */
  confirm: string
  sending: string
  cancel: string
  isDanger?: boolean
  isSending: boolean
  error: string | null
  onConfirm: () => void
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
      <h2 id={`${id}-title`}>{title}</h2>
      <p id={`${id}-text`} className="mt-3 text-sm text-muted">
        {children}
      </p>
      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onClose} disabled={isSending} className={BUTTON_CLASS}>
          {cancel}
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={isSending}
          className={isDanger ? DANGER_BUTTON_CLASS : PRIMARY_BUTTON_CLASS}
        >
          {isSending ? sending : confirm}
        </button>
      </div>
    </dialog>
  )
}
