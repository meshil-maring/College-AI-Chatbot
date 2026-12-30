import { MapPin, Plus, TriangleAlert } from 'lucide-react'
import type { SectionTimetable, TimetableEntry } from '../../../../types/timetable/classTimetables.ts'
import { classText, teacherText } from '../../timetableText.ts'
import { isAvailable, type PeriodPlace } from '../weekModel.ts'

/** A clash stops publishing; a warning only asks to look again. */
export type CellMark = 'clash' | 'warning'
const MARK_TEXT: Record<CellMark, string> = { clash: 'Clash', warning: 'Warning' }

/** The classes of one period. As a button it opens them to change, and an empty period to fill. */
export default function WeekCell({
  place,
  placeName,
  classes,
  data,
  mark,
  disabled,
  onOpen,
}: {
  place: PeriodPlace
  placeName: string
  classes: readonly TimetableEntry[]
  data: SectionTimetable
  mark: CellMark | null
  disabled: boolean
  onOpen?: (place: PeriodPlace) => void
}) {
  const subjectOf = (entry: TimetableEntry) =>
    data.subjects.find((item) => item.academic_offering_id === entry.academic_offering_id)
  const lines = classes.map((entry) => {
    const subject = subjectOf(entry)
    return (
      <span key={entry.academic_offering_id} className="block">
        <span className="block font-medium break-words text-content">{subject?.subject_name ?? 'Subject'}</span>
        {isAvailable(data, entry) ? (
          <span className="block text-xs break-words text-muted">{subject ? teacherText(subject) : null}</span>
        ) : (
          <span className="block text-xs font-semibold text-danger">No longer available</span>
        )}
        {entry.room ? (
          <span className="flex items-start gap-1 text-xs text-muted">
            <MapPin aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
            <span className="sr-only">Room</span>
            <span className="min-w-0 break-words">{entry.room}</span>
          </span>
        ) : null}
        {entry.for_group ? <span className="block text-xs text-muted">Part of the section</span> : null}
      </span>
    )
  })
  const warning = mark ? (
    <span
      className={`flex items-center gap-1 text-xs font-semibold ${mark === 'clash' ? 'text-danger' : 'text-warning'}`}
    >
      <TriangleAlert aria-hidden="true" className="size-3.5" />
      {MARK_TEXT[mark]}
    </span>
  ) : null

  if (!onOpen)
    return (
      <div className="space-y-2 p-2">
        {warning}
        {lines.length ? (
          lines
        ) : (
          <span className="text-muted">
            <span aria-hidden="true">–</span>
            <span className="sr-only">No class</span>
          </span>
        )}
      </div>
    )
  const label = classes.length
    ? `${placeName}: ${classes.map((entry) => classText(entry, subjectOf(entry))).join('; ')}${mark ? `. ${MARK_TEXT[mark]}` : ''}`
    : `Add a class: ${placeName}`
  const tone = mark === 'clash' ? 'border-danger' : classes.length ? 'border-line' : 'border-dashed border-line'
  return (
    <button
      type="button"
      aria-label={label}
      data-cell={`${place.weekday}:${place.period_id}`}
      disabled={disabled}
      onClick={() => onOpen(place)}
      className={`flex h-full min-h-14 w-full flex-col gap-2 rounded-lg border p-2 text-left hover:bg-hover focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed ${tone}`}
    >
      {warning}
      {lines.length ? lines : <Plus aria-hidden="true" className="m-auto size-4 text-muted" />}
    </button>
  )
}
