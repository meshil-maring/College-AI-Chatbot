import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck } from 'lucide-react'
import { queryClient } from '../../../../lib/queryClient.ts'
import type { ClassRegister } from '../../../../types/attendance.ts'
import { PRIMARY_BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { Definition, EmptyBlock, SectionCard } from '../../../student/shared/SectionState.tsx'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import WorkspaceLink from '../../../workspace/WorkspaceLink.tsx'
import { classPlacement, peopleList } from '../../classes/classLabels.ts'
import ClassPageHeader from '../../classes/ClassPageHeader.tsx'
import ClassReadState from '../../classes/ClassReadState.tsx'
import { markClassPath, subjectClassPath } from '../../classes/classRoutes.ts'
import type { FacultySource } from '../../shared/facultySource.ts'
import { classRegisterOptions } from '../attendanceQueries.ts'
import { accessNote } from '../attendanceText.ts'
import HeldClassesTable from './HeldClassesTable.tsx'
import StudentShareTable from './StudentShareTable.tsx'

/** The attendance of one subject class: every class held and every student's share. */
export default function ClassRegisterPage({ source, offeringId }: { source: FacultySource; offeringId: string }) {
  const query = useQuery(classRegisterOptions(source, offeringId), queryClient)
  const data = query.isError ? undefined : query.data
  return (
    <>
      <ClassPageHeader
        title={data ? `Attendance: ${data.subject_name}` : 'Attendance'}
        description={data && `${data.subject_code} · ${classPlacement(data)}`}
        back={{ href: subjectClassPath(offeringId), label: 'Class' }}
        actions={
          data?.editable_from ? (
            <WorkspaceLink href={markClassPath(offeringId)} className={PRIMARY_BUTTON_CLASS}>
              <ClipboardCheck aria-hidden="true" className="size-4" />
              Mark attendance
            </WorkspaceLink>
          ) : null
        }
      />
      {data ? <RegisterDetails data={data} /> : <ClassReadState query={query} loading="Loading attendance…" />}
    </>
  )
}

function RegisterDetails({ data }: { data: ClassRegister }) {
  const low = data.students.filter((student) => student.is_low).length
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Definition label="Teacher" value={peopleList(data.teacher_names) || 'No teacher assigned'} />
          <Definition label="Classes held" value={data.sessions.length || 'None yet'} />
          <Definition label={`Students below ${data.minimum_percent}%`} value={low || 'None'} />
          <Definition
            label="Term dates"
            value={`${formatDay(data.term_starts_on)} to ${formatDay(data.term_ends_on)}`}
          />
        </dl>
        <p className="text-xs text-muted">{accessNote(data)}</p>
      </div>
      <SectionCard title="Classes held" headingId="held-classes">
        {data.sessions.length ? (
          <HeldClassesTable offeringId={data.academic_offering_id} sessions={data.sessions} />
        ) : (
          <EmptyBlock message="No class has been marked yet." />
        )}
      </SectionCard>
      <SectionCard title="Students" headingId="attendance-students">
        <p className="mb-3 max-w-prose text-sm text-muted">
          Late and On duty count as attended. Classes held before a student joined are not counted. A share below{' '}
          {data.minimum_percent}% is pointed out to the student as well; it blocks nothing.
        </p>
        <StudentShareTable students={data.students} minimum={data.minimum_percent} />
      </SectionCard>
    </div>
  )
}
