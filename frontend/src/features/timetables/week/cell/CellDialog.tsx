import { useId, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import type { SectionTimetable, TimetableEntry } from '../../../../types/timetable/classTimetables.ts'
import { BUTTON_CLASS, PRIMARY_BUTTON_CLASS, SELECT_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { useWorkspaceDialog } from '../../../workspace/useWorkspaceDialog.ts'
import { periodTimes } from '../../timetableText.ts'
import { placeText } from '../clashText.ts'
import { classesAt, classPeriods, isSameCell, runLength, type CellClass, type PeriodPlace } from '../weekModel.ts'
import { cellRows, emptyRow, isDoubleBooked, readRows, type ClassRow } from './cellRows.ts'
import ClassFields from './ClassFields.tsx'

/**
 * Chooses the classes of one period, or of several in a row as for a practical. It
 * only changes the week on the page; saving the draft is a step of its own.
 */
export default function CellDialog({
  data,
  entries,
  place,
  onApply,
  onClose,
}: {
  data: SectionTimetable
  entries: readonly TimetableEntry[]
  place: PeriodPlace
  onApply: (periodIds: string[], classes: CellClass[]) => void
  onClose: () => void
}) {
  // A clash is opened from a list that may be gone afterwards; its period is still there.
  const dialog = useWorkspaceDialog(`[data-cell="${place.weekday}:${place.period_id}"]`)
  const id = useId()
  const before = classesAt(entries, place)
  const all = classPeriods(data)
  const following = all.slice(all.findIndex((period) => period.period_id === place.period_id))
  const [rows, setRows] = useState<ClassRow[]>(() => cellRows(before))
  const [length, setLength] = useState(() => runLength(entries, place, all))
  const [problem, setProblem] = useState<{ problem: string; key: number } | null>(null)
  const form = useRef<HTMLFormElement>(null)

  const change = (next: ClassRow[]) => {
    setProblem(null)
    setRows(next)
  }
  const isFree = (row: ClassRow) => (subject: { academic_offering_id: string }) =>
    !rows.some((other) => other !== row && other.academic_offering_id === subject.academic_offering_id)
  const chosen = following.slice(0, length)
  const replaced = chosen.slice(1).filter(({ period_id }) => {
    const there = classesAt(entries, { ...place, period_id })
    return there.length > 0 && !isSameCell(there, before)
  })
  const rooms = [...new Set(entries.flatMap((entry) => entry.room ?? []))].sort()
  const canAdd = data.subjects.some((subject) => subject.is_active && isFree(emptyRow())(subject))

  function apply(event: FormEvent) {
    event.preventDefault()
    const read = readRows(rows, data.subjects)
    if ('classes' in read)
      return onApply(
        chosen.map((period) => period.period_id),
        read.classes,
      )
    flushSync(() => setProblem(read))
    form.current?.querySelector<HTMLElement>(`[data-class="${read.key}"]`)?.focus()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-6 text-content shadow-overlay"
    >
      <h2 id={`${id}-title`}>{placeText(place, data.periods)}</h2>
      <p className="mt-1 text-sm text-muted">{periodTimes(following[0])}</p>
      <form ref={form} onSubmit={apply} noValidate className="mt-4 space-y-4">
        <datalist id="timetable-rooms">
          {rooms.map((room) => (
            <option key={room} value={room} />
          ))}
        </datalist>
        {rows.length ? (
          <ul className="divide-y divide-line">
            {rows.map((row) => (
              <li key={row.key} className="py-4 first:pt-0 last:pb-0">
                <ClassFields
                  id={`${id}-${row.key}`}
                  row={row}
                  subjects={data.subjects.filter(isFree(row))}
                  isWrong={problem?.key === row.key}
                  onChange={(changes) => change(rows.map((other) => (other === row ? { ...row, ...changes } : other)))}
                  onRemove={() => change(rows.filter((other) => other !== row))}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted">No class in this period.</p>
        )}
        {canAdd ? (
          <button type="button" onClick={() => change([...rows, emptyRow()])} className={BUTTON_CLASS}>
            {rows.length ? 'Add another subject at this time' : 'Add a class'}
          </button>
        ) : null}
        {isDoubleBooked(rows, data.subjects) ? (
          <p role="status" className="text-sm text-warning">
            Students cannot be in two classes at once. If the section is split into groups, tick “Only a part of the
            section” for each.
          </p>
        ) : null}
        {following.length > 1 ? (
          <div>
            <label htmlFor={`${id}-length`} className="block text-sm font-medium text-content">
              For how long
            </label>
            <select
              id={`${id}-length`}
              value={length}
              aria-describedby={replaced.length ? `${id}-replaced` : undefined}
              onChange={(event) => setLength(Number(event.target.value))}
              className={`${SELECT_CLASS} mt-2 w-full`}
            >
              {following.map((period, index) => (
                <option key={period.period_id} value={index + 1}>
                  {index ? `${following[0].name} to ${period.name} (${index + 1} periods)` : `${period.name} only`}
                </option>
              ))}
            </select>
            {replaced.length ? (
              <p id={`${id}-replaced`} role="status" className="mt-1 text-xs text-warning">
                This replaces what is in {replaced.map((period) => period.name).join(', ')}.
              </p>
            ) : null}
          </div>
        ) : null}
        {problem ? (
          <p role="alert" className="text-sm text-danger">
            {problem.problem}
          </p>
        ) : null}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={BUTTON_CLASS}>
            Cancel
          </button>
          <button type="submit" className={PRIMARY_BUTTON_CLASS}>
            Done
          </button>
        </div>
      </form>
    </dialog>
  )
}
