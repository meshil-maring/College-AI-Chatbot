import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { TriangleAlert } from 'lucide-react'
import { queryClient } from '../../../lib/queryClient.ts'
import type { MyAttendance } from '../../../types/attendance.ts'
import { BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { hasPermission } from '../../auth/access/permissions.ts'
import { useAuth } from '../../auth/session/AuthProvider.tsx'
import { EmptyBlock, ErrorBlock, LoadingBlock, SectionCard } from '../shared/SectionState.tsx'
import { useAccessDenial } from '../shared/useAccessDenial.ts'
import { useStudentSource, type StudentSource } from '../shared/useStudentSource.ts'
import { attendanceTerms, type AttendanceTerm } from './attendanceTerms.ts'
import { myAttendanceOptions } from './myAttendanceQueries.ts'
import SubjectItem from './SubjectItem.tsx'

/** The signed-in student's own attendance, subject by subject. */
export default function AttendancePage() {
  const { user } = useAuth()
  const source = useStudentSource()
  if (!source || !hasPermission(user?.effective_permissions, 'registration.own.read'))
    return <p role="status">Attendance is unavailable for this account.</p>
  return <OwnAttendance key={source.identity} source={source} />
}

function OwnAttendance({ source }: { source: StudentSource }) {
  const query = useQuery(myAttendanceOptions(source), queryClient)
  useAccessDenial(query.error)
  if (query.isError) return <ErrorBlock message={query.error.message} onRetry={() => void query.refetch()} />
  if (!query.data) return <LoadingBlock label="Loading your attendance…" />
  return <TermList source={source} data={query.data} />
}

function TermList({ source, data }: { source: StudentSource; data: MyAttendance }) {
  const [showOthers, setShowOthers] = useState(false)
  const [first, ...others] = attendanceTerms(data.subjects)
  if (!first)
    return <EmptyBlock message="You have no subjects yet. They appear here when you finish Semester Registration." />
  return (
    <div className="space-y-6">
      <LowNotice term={first} minimum={data.minimum_percent} />
      <p className="max-w-prose text-sm text-muted">
        Your teachers mark each class. Late and On duty count as attended. If a mark is wrong, tell the teacher within{' '}
        {data.teacher_days} days of that class; after that, only a Head of Department can correct it.
      </p>
      {(showOthers ? [first, ...others] : [first]).map((term, index) => (
        <SectionCard key={term.title} title={term.title} headingId={`attendance-term-${index}`}>
          <ul className="divide-y divide-line">
            {term.subjects.map((subject) => (
              <SubjectItem
                key={subject.academic_offering_id}
                source={source}
                subject={subject}
                minimum={data.minimum_percent}
              />
            ))}
          </ul>
        </SectionCard>
      ))}
      {others.length ? (
        <button type="button" onClick={() => setShowOthers(!showOthers)} className={BUTTON_CLASS}>
          {showOthers ? 'Hide other terms' : `Show other terms (${others.length})`}
        </button>
      ) : null}
    </div>
  )
}

/** Says plainly which subjects are low in the term shown first. */
function LowNotice({ term, minimum }: { term: AttendanceTerm; minimum: number }) {
  const low = term.subjects.filter((subject) => subject.is_low)
  if (!low.length) return null
  return (
    <div className="flex items-start gap-3 rounded-lg border border-warning bg-warning-bg p-4 text-sm">
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
      <p className="min-w-0 break-words text-content">
        <span className="font-semibold text-warning">
          Your attendance is below {minimum}% in {low.length} {low.length === 1 ? 'subject' : 'subjects'}.
        </span>{' '}
        {low.map((subject) => subject.subject_name).join(', ')}
      </p>
    </div>
  )
}
