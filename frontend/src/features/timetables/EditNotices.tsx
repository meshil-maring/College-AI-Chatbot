import { BUTTON_CLASS } from '../admin/staff-faculty/StaffFacultyUI.tsx'

interface Edit {
  isRestored: boolean
  isBehind: boolean
  clear: () => void
  rebase: (version: number) => void
}

/** Says that unsaved changes were kept, or that someone else saved meanwhile, and lets the maker choose. */
export default function EditNotices({ edit, version }: { edit: Edit; version: number }) {
  if (edit.isBehind)
    return (
      <div role="alert" className="space-y-3 rounded-lg border border-warning bg-warning-bg p-4 text-sm text-warning">
        <p>
          Someone else changed this after you started. You can see their version, or keep yours and save it over theirs.
        </p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={edit.clear} className={BUTTON_CLASS}>
            Show their version
          </button>
          <button type="button" onClick={() => edit.rebase(version)} className={BUTTON_CLASS}>
            Keep my changes
          </button>
        </div>
      </div>
    )
  if (!edit.isRestored) return null
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-lg border border-info bg-info-bg px-3 py-1 text-sm text-info">
      <p>Your unsaved changes were kept.</p>
      <button type="button" onClick={edit.clear} className="min-h-10 underline underline-offset-4">
        Discard them
      </button>
    </div>
  )
}
