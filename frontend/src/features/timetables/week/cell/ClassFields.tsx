import type { TimetableSubject } from '../../../../types/timetable/classTimetables.ts'
import { BUTTON_CLASS, SELECT_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { teacherText } from '../../timetableText.ts'
import type { ClassRow } from './cellRows.ts'

const subjectOption = (subject: TimetableSubject) =>
  `${subject.subject_name} (${subject.subject_code})${subject.is_active ? (subject.is_required ? '' : ' – optional') : ' – no longer available'}`

/** The subject, the room and who has the class. The teacher follows from the subject. */
export default function ClassFields({
  id,
  row,
  subjects,
  isWrong,
  onChange,
  onRemove,
}: {
  id: string
  row: ClassRow
  /** Those not chosen in another row of the period. */
  subjects: readonly TimetableSubject[]
  isWrong: boolean
  onChange: (changes: Partial<ClassRow>) => void
  onRemove: () => void
}) {
  const subject = subjects.find((item) => item.academic_offering_id === row.academic_offering_id)
  return (
    <div role="group" aria-label={subject?.subject_name ?? 'New class'} className="space-y-3">
      <div>
        <label htmlFor={`${id}-subject`} className="block text-sm font-medium text-content">
          Subject
        </label>
        <select
          id={`${id}-subject`}
          data-class={row.key}
          value={row.academic_offering_id}
          aria-invalid={isWrong || undefined}
          aria-describedby={subject ? `${id}-teacher` : undefined}
          onChange={(event) => onChange({ academic_offering_id: event.target.value })}
          className={`${SELECT_CLASS} mt-2 w-full`}
        >
          <option value="">Choose a subject</option>
          {subjects
            .filter((item) => item.is_active || item === subject)
            .map((item) => (
              <option key={item.academic_offering_id} value={item.academic_offering_id}>
                {subjectOption(item)}
              </option>
            ))}
        </select>
        {subject ? (
          <p id={`${id}-teacher`} className="mt-1 text-xs text-muted">
            {subject.teacher_names.length ? `Taught by ${teacherText(subject)}` : teacherText(subject)}
          </p>
        ) : null}
      </div>
      <div>
        <label htmlFor={`${id}-room`} className="block text-sm font-medium text-content">
          Room (optional)
        </label>
        <input
          id={`${id}-room`}
          type="text"
          maxLength={60}
          autoComplete="off"
          list="timetable-rooms"
          value={row.room}
          onChange={(event) => onChange({ room: event.target.value })}
          className={`${SELECT_CLASS} mt-2 w-full`}
        />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="inline-flex min-h-10 items-center gap-2 text-sm text-content">
          <input
            type="checkbox"
            checked={row.for_group}
            onChange={(event) => onChange({ for_group: event.target.checked })}
            className="size-4 accent-accent"
          />
          Only a part of the section
        </label>
        <button
          type="button"
          aria-label={`Remove ${subject?.subject_name ?? 'this class'}`}
          onClick={onRemove}
          className={BUTTON_CLASS}
        >
          Remove
        </button>
      </div>
    </div>
  )
}
