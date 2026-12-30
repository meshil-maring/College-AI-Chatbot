import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { saveCollegeSchedule } from '../../../services/academics/classTimetablesApi.ts'
import type { CollegeSchedule } from '../../../types/timetable/classTimetables.ts'
import type { FacultySource } from '../../faculty/shared/facultySource.ts'
import SaveBar from '../../faculty/shared/SaveBar.tsx'
import { useUnsavedWarning } from '../../faculty/shared/useUnsavedWarning.ts'
import { SectionCard } from '../../student/shared/SectionState.tsx'
import EditNotices from '../EditNotices.tsx'
import { useTimetableChange } from '../useTimetableChange.ts'
import { useVersionedEdit } from '../useVersionedEdit.ts'
import { dayEntry, isSameDay, readDay, suggestedDay, type DayEntry, type DayToSave } from './dayEntry.ts'
import PeriodRows from './PeriodRows.tsx'
import TimeZoneField from './TimeZoneField.tsx'
import WorkingDays from './WorkingDays.tsx'

/** Sets the working days and the periods for the whole college, all at once. */
export default function DayForm({ source, data }: { source: FacultySource; data: CollegeSchedule }) {
  const isFirst = data.schedule_version === 0
  const edit = useVersionedEdit({
    scope: source.scope,
    id: 'college-day',
    saved: isFirst ? null : dayEntry(data),
    version: data.schedule_version,
    isSame: isSameDay,
  })
  const entry = edit.value ?? suggestedDay(data.time_zone)
  const [problem, setProblem] = useState<{ problem: string; field?: string } | null>(null)
  const form = useRef<HTMLDivElement>(null)
  const saving = useTimetableChange({
    source,
    send: async (day: DayToSave) => {
      const saved = await saveCollegeSchedule(source.token, { version: edit.base, ...day })
      edit.forget()
      return saved
    },
    saved: 'Period times saved',
    failed: 'The period times were not saved',
  })
  useUnsavedWarning(edit.isDirty)

  function change(changes: Partial<DayEntry>) {
    setProblem(null)
    edit.change({ ...entry, ...changes })
  }
  function onSave() {
    if (edit.isBehind) return setProblem({ problem: 'Choose which version to keep first.' })
    if (!isFirst && !edit.isDirty) return setProblem({ problem: 'Nothing has changed since the last save.' })
    const read = readDay(entry)
    if ('day' in read) {
      setProblem(null)
      return saving.send(read.day, edit.clear)
    }
    flushSync(() => setProblem(read))
    if (read.field) form.current?.querySelector<HTMLElement>(`[name="${read.field}"]`)?.focus()
  }

  const classes = entry.periods.filter((row) => !row.is_break).length
  const standing = edit.isDirty ? 'Not saved yet' : 'Saved'
  return (
    <div ref={form} className="space-y-6">
      <EditNotices edit={edit} version={data.schedule_version} />
      <SectionCard title="Working days and periods" headingId="college-day">
        <div className="space-y-6">
          {isFirst ? (
            <p className="max-w-prose text-sm text-muted">
              Nothing is saved yet. These times are only a suggestion: change them to match your college, then save.
            </p>
          ) : null}
          <WorkingDays
            days={entry.working_days}
            used={data.used_weekdays}
            disabled={saving.isSending}
            onChange={(working_days) => change({ working_days })}
          />
          <PeriodRows
            rows={entry.periods}
            used={data.used_period_ids}
            wrong={problem?.field}
            disabled={saving.isSending}
            onChange={(periods) => change({ periods })}
          />
          <TimeZoneField
            value={entry.time_zone}
            disabled={saving.isSending}
            onChange={(time_zone) => change({ time_zone })}
          />
        </div>
      </SectionCard>
      <SaveBar
        summary={`${classes} ${classes === 1 ? 'period' : 'periods'} for classes · ${isFirst ? 'Not saved yet' : standing}`}
        problem={problem?.problem ?? saving.error?.message ?? null}
        label="Save period times"
        isSending={saving.isSending}
        onSave={onSave}
      />
    </div>
  )
}
