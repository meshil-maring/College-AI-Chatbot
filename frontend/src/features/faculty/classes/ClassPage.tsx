import { useQuery } from '@tanstack/react-query'
import { ClipboardCheck } from 'lucide-react'
import { queryClient } from '../../../lib/queryClient.ts'
import type { SubjectClassDetails } from '../../../types/faculty/myClasses.ts'
import { BUTTON_CLASS, PRIMARY_BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { SectionCard } from '../../student/shared/SectionState.tsx'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import type { FacultySource } from '../shared/facultySource.ts'
import ClassFacts from './ClassFacts.tsx'
import { classPlacement, peopleList, sectionTitle } from './classLabels.ts'
import ClassPageHeader from './ClassPageHeader.tsx'
import { subjectClassOptions } from './classQueries.ts'
import ClassReadState from './ClassReadState.tsx'
import { classAttendancePath, classMarksPath, classSectionPath, markClassPath } from './classRoutes.ts'
import StudentTable from './tables/StudentTable.tsx'

/** One subject taught to one section, with the students in it. */
export default function ClassPage({ source, offeringId }: { source: FacultySource; offeringId: string }) {
  const query = useQuery(subjectClassOptions(source, offeringId), queryClient)
  const data = query.isError ? undefined : query.data
  return (
    <>
      <ClassPageHeader
        title={data ? `${data.subject_name} (${data.subject_code})` : 'Class'}
        description={data && classPlacement(data)}
        actions={data && <RecordLinks data={data} />}
      />
      {data ? <ClassDetails data={data} /> : <ClassReadState query={query} loading="Loading the class…" />}
    </>
  )
}

/** Everyone who opens the class sees its marks and attendance; marking a class is the teacher's daily task. */
function RecordLinks({ data }: { data: SubjectClassDetails }) {
  return (
    <>
      <WorkspaceLink href={classMarksPath(data.academic_offering_id)} className={BUTTON_CLASS}>
        View marks
      </WorkspaceLink>
      <WorkspaceLink href={classAttendancePath(data.academic_offering_id)} className={BUTTON_CLASS}>
        View attendance
      </WorkspaceLink>
      {data.is_teacher && data.period === 'current' ? (
        <WorkspaceLink href={markClassPath(data.academic_offering_id)} className={PRIMARY_BUTTON_CLASS}>
          <ClipboardCheck aria-hidden="true" className="size-4" />
          Mark attendance
        </WorkspaceLink>
      ) : null}
    </>
  )
}

function ClassDetails({ data }: { data: SubjectClassDetails }) {
  return (
    <div className="space-y-6">
      <ClassFacts
        item={data}
        first={{ label: 'Teacher', value: peopleList(data.teacher_names) || 'No teacher assigned' }}
      />
      <SectionCard
        title="Students"
        headingId="class-students"
        action={
          data.can_open_section ? (
            <WorkspaceLink
              href={classSectionPath(data.academic_section_id)}
              label={`View section ${sectionTitle(data)}`}
              className={BUTTON_CLASS}
            >
              View section
            </WorkspaceLink>
          ) : null
        }
      >
        {data.is_required ? null : (
          <p className="mb-3 text-sm text-muted">
            This is an optional subject. Students who have not registered yet may choose a different one.
          </p>
        )}
        <StudentTable label={`Students of ${data.subject_name}`} students={data.students} />
      </SectionCard>
    </div>
  )
}
