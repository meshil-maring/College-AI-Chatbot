import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import type { SubjectClassDetails } from '../../../types/faculty/myClasses.ts'
import { BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { SectionCard } from '../../student/shared/SectionState.tsx'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import type { FacultySource } from '../shared/facultySource.ts'
import ClassFacts from './ClassFacts.tsx'
import { classPlacement, peopleList, sectionTitle } from './classLabels.ts'
import ClassPageHeader from './ClassPageHeader.tsx'
import { subjectClassOptions } from './classQueries.ts'
import ClassReadState from './ClassReadState.tsx'
import { classSectionPath } from './classRoutes.ts'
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
      />
      {data ? <ClassDetails data={data} /> : <ClassReadState query={query} loading="Loading the class…" />}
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
