import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../../lib/queryClient.ts'
import type { MarkedClassDetails } from '../../../../types/attendance.ts'
import { formatMoment, heldLabel, markCounts } from '../../../attendance/attendanceLabels.ts'
import MarkBadge from '../../../attendance/MarkBadge.tsx'
import { Definition, SectionCard } from '../../../student/shared/SectionState.tsx'
import ClassPageHeader from '../../classes/ClassPageHeader.tsx'
import ClassReadState from '../../classes/ClassReadState.tsx'
import { classAttendancePath } from '../../classes/classRoutes.ts'
import type { FacultySource } from '../../shared/facultySource.ts'
import { markedClassOptions } from '../attendanceQueries.ts'
import { attendanceSubject, changeNote } from '../attendanceText.ts'
import CorrectionForm from './CorrectionForm.tsx'
import CorrectionHistory from '../../shared/CorrectionHistory.tsx'
import MarkedStudentsTable from './MarkedStudentsTable.tsx'

/** One class held: its marks, to correct or to read, and every correction made since. */
export default function MarkedClassPage({
  source,
  offeringId,
  sessionId,
}: {
  source: FacultySource
  offeringId: string
  sessionId: string
}) {
  const query = useQuery(markedClassOptions(source, offeringId, sessionId), queryClient)
  const data = query.isError ? undefined : query.data
  return (
    <>
      <ClassPageHeader
        title={data ? `Attendance on ${heldLabel(data)}` : 'Attendance'}
        description={data && attendanceSubject(data)}
        back={{ href: classAttendancePath(offeringId), label: 'Attendance' }}
      />
      {data ? (
        <MarkedClassBody source={source} data={data} />
      ) : (
        <ClassReadState query={query} loading="Loading the class…" />
      )}
    </>
  )
}

function MarkedClassBody({ source, data }: { source: FacultySource; data: MarkedClassDetails }) {
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <dl className="grid gap-3 lg:grid-cols-3">
          <Definition label="Marks" value={markCounts(data.counts)} />
          <Definition label="Marked by" value={`${data.marked_by_name}, ${formatMoment(data.marked_at)}`} />
          <Definition
            label="Last corrected"
            value={data.changed_at ? `${data.changed_by_name}, ${formatMoment(data.changed_at)}` : 'Not corrected'}
          />
        </dl>
        <p className="text-xs text-muted">{changeNote(data)}</p>
      </div>
      {data.can_change ? (
        <CorrectionForm source={source} data={data} />
      ) : (
        <SectionCard title="Students" headingId="marked-students">
          <MarkedStudentsTable students={data.students} />
        </SectionCard>
      )}
      {data.changes.length ? (
        <CorrectionHistory changes={data.changes} showMark={(mark) => <MarkBadge mark={mark} />} />
      ) : null}
    </div>
  )
}
