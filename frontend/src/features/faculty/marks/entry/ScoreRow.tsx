import { memo } from 'react'
import { SELECT_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { CLEAR_OF_BARS } from '../../shared/SaveBar.tsx'
import { ABSENT, isBelowPass, type ScoreRowData } from './scoreEntry.ts'

/** One student with a mark to type, or an Absent box to tick. Typing a mark ends an absence. */
function ScoreRow({
  row,
  maximum,
  passMark,
  needsMark,
  disabled,
  onEnter,
}: {
  row: ScoreRowData
  maximum: number
  passMark: number | null
  /** Points out a missing mark after someone tried to publish. */
  needsMark: boolean
  disabled: boolean
  onEnter: (studentId: string, text: string) => void
}) {
  const { student_id: id, text, entered } = row
  const isAbsent = text === ABSENT
  const isWrong = entered === undefined
  return (
    <li data-student={id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3">
      <div className="min-w-0 flex-1 basis-56">
        <p id={`student-${id}`} className="text-sm font-medium break-words text-content">
          {row.name}
        </p>
        <p id={`about-${id}`} className="text-xs break-words text-muted">
          {row.register_number ?? row.university_roll_number ?? 'No register number'}
          {row.note ? ` · ${row.note}` : ''}
          {isWrong ? <span className="font-semibold text-danger"> · Enter a mark from 0 to {maximum}</span> : null}
          {needsMark ? <span className="font-semibold text-danger"> · Needs a mark</span> : null}
          {isBelowPass(entered, passMark) ? (
            <span className="font-semibold text-warning"> · Below the pass mark</span>
          ) : null}
        </p>
      </div>
      <div className="flex items-center gap-4">
        <span className="flex items-center gap-2 text-sm text-muted tabular-nums">
          <input
            type="text"
            inputMode="decimal"
            autoComplete="off"
            maxLength={7}
            data-score=""
            aria-labelledby={`student-${id}`}
            aria-describedby={`about-${id}`}
            aria-invalid={isWrong || needsMark || undefined}
            value={isAbsent ? '' : text}
            disabled={disabled}
            onChange={(event) => onEnter(id, event.target.value)}
            className={`${SELECT_CLASS} ${CLEAR_OF_BARS} w-20 text-right aria-invalid:border-danger`}
          />
          of {maximum}
        </span>
        <label className="flex min-h-10 cursor-pointer items-center gap-2 text-sm text-content">
          <input
            type="checkbox"
            aria-describedby={`student-${id}`}
            checked={isAbsent}
            disabled={disabled}
            onChange={(event) => onEnter(id, event.target.checked ? ABSENT : '')}
            className={CLEAR_OF_BARS}
          />
          Absent
        </label>
      </div>
    </li>
  )
}

export default memo(
  ScoreRow,
  (before, after) =>
    before.row.text === after.row.text &&
    before.row.mark === after.row.mark &&
    before.row.note === after.row.note &&
    before.row.name === after.row.name &&
    before.maximum === after.maximum &&
    before.passMark === after.passMark &&
    before.needsMark === after.needsMark &&
    before.disabled === after.disabled &&
    before.onEnter === after.onEnter,
)
