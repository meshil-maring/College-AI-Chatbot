import type { Mark } from '../../../types/faculty/classMarks.ts'
import { Badge } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { markText } from './marksText.ts'

/** One mark: a number, or a badge for an absence and for no mark. */
export default function MarkValue({ mark, isBelowPass = false }: { mark: Mark; isBelowPass?: boolean }) {
  if (typeof mark !== 'number') return <Badge tone={mark ? 'danger' : 'neutral'}>{markText(mark)}</Badge>
  return (
    <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
      <span className="font-semibold text-content">{markText(mark)}</span>
      {isBelowPass ? <Badge tone="warning">Below pass mark</Badge> : null}
    </span>
  )
}
