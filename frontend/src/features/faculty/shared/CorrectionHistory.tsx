import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { formatMoment } from '../../attendance/attendanceLabels.ts'
import { SectionCard } from '../../student/shared/SectionState.tsx'

const MADE_AS = { teacher: 'subject teacher', head: 'Head of Department' } as const

interface Correction<Mark> {
  change_id: string
  name: string
  changed_at: string
  changed_by_name: string
  changed_as: keyof typeof MADE_AS
  mark_before: Mark
  mark_after: Mark
}

/** Every correction, newest first: whose mark, what it was, and who changed it. */
export default function CorrectionHistory<Mark>({
  changes,
  showMark,
}: {
  changes: readonly Correction<Mark>[]
  showMark: (mark: Mark) => ReactNode
}) {
  return (
    <SectionCard title="Corrections" headingId="corrections">
      <ul className="divide-y divide-line">
        {changes.map((change) => (
          <li key={change.change_id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1 basis-64">
              <p className="text-sm font-medium break-words text-content">{change.name}</p>
              <p className="text-xs break-words text-muted">
                {change.changed_by_name} ({MADE_AS[change.changed_as]}), {formatMoment(change.changed_at)}
              </p>
            </div>
            <p className="flex items-center gap-2">
              {showMark(change.mark_before)}
              <ArrowRight aria-hidden="true" className="size-4 text-muted" />
              <span className="sr-only">changed to</span>
              {showMark(change.mark_after)}
            </p>
          </li>
        ))}
      </ul>
    </SectionCard>
  )
}
