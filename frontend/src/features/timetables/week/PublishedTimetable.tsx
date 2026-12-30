import { useState } from 'react'
import { removeTimetable } from '../../../services/academics/classTimetablesApi.ts'
import type { SectionTimetable, Timetable } from '../../../types/timetable/classTimetables.ts'
import { BUTTON_CLASS, DANGER_BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { formatMoment } from '../../attendance/attendanceLabels.ts'
import ConfirmDialog from '../../faculty/shared/ConfirmDialog.tsx'
import type { FacultySource } from '../../faculty/shared/facultySource.ts'
import { SectionCard } from '../../student/shared/SectionState.tsx'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { useTimetableChange } from '../useTimetableChange.ts'
import ClashList from './ClashList.tsx'
import { clashCount } from './clashText.ts'
import WeekTable from './grid/WeekTable.tsx'

/** "In use now", or the day it begins. */
export const timetableTitle = (timetable: Timetable) =>
  timetable.status === 'current' ? 'In use now' : `From ${formatDay(timetable.starts_on)}`

/**
 * A published timetable, to read. It is changed by publishing a newer one, and one that
 * has not begun can be withdrawn. Clashes here came after it was published, as when a
 * teacher was assigned later.
 */
export default function PublishedTimetable({
  source,
  data,
  timetable,
  onChange,
}: {
  source: FacultySource
  data: SectionTimetable
  timetable: Timetable
  /** Starts the next version from this one; left out when there is a draft already. */
  onChange?: () => void
}) {
  const [isAsking, setAsking] = useState(false)
  const withdrawing = useTimetableChange({
    source,
    send: () => removeTimetable(source.token, data.academic_section_id, timetable.timetable_id, data.version),
    saved: 'Timetable withdrawn',
    failed: 'The timetable was not withdrawn',
  })
  const { clashes } = timetable
  const blocking = clashes.filter((clash) => clash.blocks).length
  const canWithdraw = data.can_change && timetable.status === 'upcoming'
  return (
    <div className="space-y-6">
      {clashes.length ? (
        <SectionCard title={blocking ? clashCount(blocking) : 'Please check'} headingId="published-clashes">
          <p className="mb-3 max-w-prose text-sm text-muted">
            Found after this timetable was published. It stays in use; publish a changed one to fix them.
          </p>
          <ClashList data={data} clashes={clashes} />
        </SectionCard>
      ) : null}
      <SectionCard
        title={timetableTitle(timetable)}
        headingId="published-timetable"
        action={
          <div className="flex flex-wrap gap-2">
            {canWithdraw ? (
              <button
                type="button"
                onClick={() => {
                  withdrawing.clearError()
                  setAsking(true)
                }}
                className={DANGER_BUTTON_CLASS}
              >
                Withdraw
              </button>
            ) : null}
            {onChange ? (
              <button type="button" onClick={onChange} className={BUTTON_CLASS}>
                Change this timetable
              </button>
            ) : null}
          </div>
        }
      >
        <p className="mb-4 text-sm text-muted">
          Used from {formatDay(timetable.starts_on)} to {formatDay(timetable.ends_on ?? data.term_ends_on)}.
          {timetable.published_at
            ? ` Published by ${timetable.published_by_name ?? 'a former member'}, ${formatMoment(timetable.published_at)}.`
            : ''}
        </p>
        <WeekTable
          label={`Week, ${timetableTitle(timetable).toLowerCase()}`}
          data={data}
          entries={timetable.entries}
          clashes={clashes}
        />
      </SectionCard>
      {isAsking ? (
        <ConfirmDialog
          title="Withdraw this timetable?"
          confirm="Withdraw timetable"
          sending="Withdrawing…"
          cancel="Keep it"
          isDanger
          isSending={withdrawing.isSending}
          error={withdrawing.error?.message ?? null}
          onConfirm={() => withdrawing.send(undefined, () => setAsking(false))}
          onClose={() => setAsking(false)}
        >
          It was to start on {formatDay(timetable.starts_on)}. The timetable before it, if there is one, then goes on.
        </ConfirmDialog>
      ) : null}
    </div>
  )
}
