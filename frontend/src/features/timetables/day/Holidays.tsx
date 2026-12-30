import { useState } from 'react'
import { removeHoliday } from '../../../services/academics/classTimetablesApi.ts'
import type { CollegeHoliday, CollegeSchedule } from '../../../types/timetable/classTimetables.ts'
import { BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import ConfirmDialog from '../../faculty/shared/ConfirmDialog.tsx'
import type { FacultySource } from '../../faculty/shared/facultySource.ts'
import { EmptyBlock, SectionCard } from '../../student/shared/SectionState.tsx'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { useTimetableChange } from '../useTimetableChange.ts'
import HolidayForm from './HolidayForm.tsx'

const holidayDays = ({ starts_on, ends_on }: CollegeHoliday) =>
  starts_on === ends_on ? formatDay(starts_on) : `${formatDay(starts_on)} to ${formatDay(ends_on)}`

/** The days without classes. They hold for every section, and are saved one at a time. */
export default function Holidays({ source, data }: { source: FacultySource; data: CollegeSchedule }) {
  const [asked, setAsked] = useState<CollegeHoliday | null>(null)
  const removing = useTimetableChange({
    source,
    send: (holiday: CollegeHoliday) => removeHoliday(source.token, holiday.holiday_id),
    saved: 'Holiday removed',
    failed: 'The holiday was not removed',
  })
  const coming = data.holidays.filter((holiday) => holiday.ends_on >= data.today)
  const past = data.holidays.filter((holiday) => holiday.ends_on < data.today)
  const list = (label: string, holidays: readonly CollegeHoliday[]) => (
    <ul aria-label={label} className="divide-y divide-line">
      {holidays.map((holiday) => (
        <li key={holiday.holiday_id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div className="min-w-0">
            <p className="font-medium break-words text-content">{holiday.name}</p>
            <p className="text-sm text-muted">{holidayDays(holiday)}</p>
          </div>
          {data.can_change ? (
            <button
              type="button"
              aria-label={`Remove ${holiday.name}`}
              onClick={() => {
                removing.clearError()
                setAsked(holiday)
              }}
              className={BUTTON_CLASS}
            >
              Remove
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  )
  return (
    <SectionCard title="Holidays" headingId="holidays">
      <div className="space-y-4">
        <p className="text-sm text-muted">Timetables show no classes on these days.</p>
        {data.can_change ? <HolidayForm source={source} /> : null}
        {coming.length ? list('Holidays', coming) : <EmptyBlock message="No holidays from today on." />}
        {past.length ? (
          <details>
            <summary className="min-h-10 cursor-pointer py-2 text-sm font-medium text-content">
              Earlier holidays ({past.length})
            </summary>
            {list('Earlier holidays', past)}
          </details>
        ) : null}
      </div>
      {asked ? (
        <ConfirmDialog
          title="Remove this holiday?"
          confirm="Remove holiday"
          sending="Removing…"
          cancel="Keep it"
          isDanger
          isSending={removing.isSending}
          error={removing.error?.message ?? null}
          onConfirm={() => removing.send(asked, () => setAsked(null))}
          onClose={() => setAsked(null)}
        >
          {asked.name}, {holidayDays(asked)}. Timetables show classes on these days again.
        </ConfirmDialog>
      ) : null}
    </SectionCard>
  )
}
