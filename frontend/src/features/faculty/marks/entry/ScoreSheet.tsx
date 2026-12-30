import type { KeyboardEvent } from 'react'
import { EmptyBlock } from '../../../student/shared/SectionState.tsx'
import { searchStudents } from '../../classes/classLabels.ts'
import StudentSearch from '../../classes/tables/StudentSearch.tsx'
import type { ScoreRowData } from './scoreEntry.ts'
import ScoreRow from './ScoreRow.tsx'

/** Enter goes to the next student, so a list of marks is typed without the mouse. */
function goToNext(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Enter' || !(event.target instanceof HTMLInputElement) || !event.target.matches('[data-score]'))
    return
  event.preventDefault()
  const fields = [...event.currentTarget.querySelectorAll<HTMLInputElement>('[data-score]')]
  const next = fields[fields.indexOf(event.target) + (event.shiftKey ? -1 : 1)]
  next?.focus()
  next?.select()
}

/** Every student with their mark, and a search. */
export default function ScoreSheet({
  label,
  rows,
  maximum,
  passMark,
  search,
  onSearch,
  onEnter,
  showMissing,
  disabled,
}: {
  label: string
  rows: readonly ScoreRowData[]
  maximum: number
  passMark: number | null
  search: string
  onSearch: (value: string) => void
  onEnter: (studentId: string, text: string) => void
  showMissing: boolean
  disabled: boolean
}) {
  const visible = searchStudents(rows, search)
  return (
    <div className="space-y-3">
      <StudentSearch value={search} onSearch={onSearch} />
      <p className="text-xs text-muted" aria-live="polite">
        {search.trim()
          ? `Showing ${visible.length} of ${rows.length} students`
          : 'Press Enter to go to the next student. Leave a mark empty if you do not have it yet.'}
      </p>
      {visible.length ? (
        <ul aria-label={label} onKeyDown={goToNext} className="divide-y divide-line border-y border-line">
          {visible.map((row) => (
            <ScoreRow
              key={row.student_id}
              row={row}
              maximum={maximum}
              passMark={passMark}
              needsMark={showMissing && row.required && row.entered === null}
              disabled={disabled}
              onEnter={onEnter}
            />
          ))}
        </ul>
      ) : (
        <EmptyBlock message="No students match this search." />
      )}
    </div>
  )
}
