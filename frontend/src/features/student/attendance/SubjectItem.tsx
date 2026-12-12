import { useId, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import type { StudentSubject } from '../../../types/attendance.ts'
import { BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { heldLabel } from '../../attendance/attendanceLabels.ts'
import AttendanceShare from '../../attendance/AttendanceShare.tsx'
import MarkBadge from '../../attendance/MarkBadge.tsx'
import { ErrorBlock, LoadingBlock } from '../shared/SectionState.tsx'
import { useAccessDenial } from '../shared/useAccessDenial.ts'
import type { StudentSource } from '../shared/useStudentSource.ts'
import { mySubjectAttendanceOptions } from './myAttendanceQueries.ts'

/** One subject: the student's share of its classes, and every class when asked for. */
export default function SubjectItem({
  source,
  subject,
  minimum,
}: {
  source: StudentSource
  subject: StudentSubject
  minimum: number
}) {
  const [isOpen, setOpen] = useState(false)
  const id = useId()
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="grid gap-x-6 gap-y-3 md:grid-cols-[minmax(0,1fr)_18rem_8.5rem] md:items-center">
        <div className="min-w-0">
          <h3 id={id} className="text-sm font-semibold break-words text-content">
            {subject.subject_name} ({subject.subject_code})
          </h3>
          {subject.is_enrolled ? null : (
            <p className="text-xs break-words text-muted">
              From {subject.batch_name} · {subject.section_name}, a section you have left
            </p>
          )}
        </div>
        <AttendanceShare count={subject} minimum={minimum} />
        {subject.held_count ? (
          <button
            type="button"
            aria-expanded={isOpen}
            aria-describedby={id}
            onClick={() => setOpen(!isOpen)}
            className={`${BUTTON_CLASS} justify-self-start md:justify-self-end`}
          >
            {isOpen ? 'Hide classes' : 'View classes'}
          </button>
        ) : null}
      </div>
      {isOpen ? <OwnMarks source={source} offeringId={subject.academic_offering_id} labelledBy={id} /> : null}
    </li>
  )
}

/** The student's own mark in every class held, newest first. */
function OwnMarks({
  source,
  offeringId,
  labelledBy,
}: {
  source: StudentSource
  offeringId: string
  labelledBy: string
}) {
  const query = useQuery(mySubjectAttendanceOptions(source, offeringId), queryClient)
  useAccessDenial(query.error)
  return (
    <div className="mt-4">
      {query.isError ? (
        <ErrorBlock message={query.error.message} onRetry={() => void query.refetch()} />
      ) : query.data ? (
        <ul aria-labelledby={labelledBy} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {query.data.classes.map((item) => (
            <li
              key={item.session_id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-line px-3 py-2 text-sm text-content"
            >
              {heldLabel(item)}
              <MarkBadge mark={item.mark} />
            </li>
          ))}
        </ul>
      ) : (
        <LoadingBlock label="Loading your classes…" />
      )}
    </div>
  )
}
