import type { Mark } from '../../types/faculty/classMarks.ts'
import { Badge } from '../admin/staff-faculty/StaffFacultyUI.tsx'
import { markText } from './marksLabels.ts'

/** One mark: a number, or a badge for an absence and for no mark. */
export default function MarkValue({
  mark,
  maximum,
  isBelowPass = false,
}: {
  mark: Mark
  /** Shows what it is out of as well: "17.5 of 20", and "0 of 20" beside an absence. */
  maximum?: number
  isBelowPass?: boolean
}) {
  const of = maximum === undefined ? '' : ` of ${maximum}`
  return (
    <span className="inline-flex flex-wrap items-center gap-2 tabular-nums">
      {typeof mark === 'number' ? (
        <span className="font-semibold text-content">{`${mark}${of}`}</span>
      ) : (
        <Badge tone={mark ? 'danger' : 'neutral'}>{markText(mark)}</Badge>
      )}
      {mark === 'absent' && of ? <span className="font-semibold text-content">0{of}</span> : null}
      {isBelowPass && typeof mark === 'number' ? <Badge tone="warning">Below pass mark</Badge> : null}
    </span>
  )
}
