import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import type { ClassSectionDetails } from '../../../types/faculty/myClasses.ts'
import { BUTTON_CLASS } from '../../admin/staff-faculty/StaffFacultyUI.tsx'
import { EmptyBlock, SectionCard } from '../../student/shared/SectionState.tsx'
import WorkspaceLink from '../../workspace/WorkspaceLink.tsx'
import type { FacultySource } from '../shared/facultySource.ts'
import ClassFacts from './ClassFacts.tsx'
import { sectionTitle, termTitle } from './classLabels.ts'
import ClassPageHeader from './ClassPageHeader.tsx'
import { classSectionOptions } from './classQueries.ts'
import ClassReadState from './ClassReadState.tsx'
import { sectionTimetablePath } from './classRoutes.ts'
import ClassTable from './tables/ClassTable.tsx'
import StudentTable from './tables/StudentTable.tsx'

/** A whole section for its Class In-Charge or Head of Department. */
export default function ClassSectionPage({ source, sectionId }: { source: FacultySource; sectionId: string }) {
  const query = useQuery(classSectionOptions(source, sectionId), queryClient)
  const data = query.isError ? undefined : query.data
  return (
    <>
      <ClassPageHeader
        title={data ? sectionTitle(data) : 'Section'}
        description={data && `${data.program_name} · ${data.semester_name} · ${termTitle(data)}`}
        actions={
          // A term that has ended has no timetable to show.
          data && data.period !== 'earlier' ? (
            <WorkspaceLink href={sectionTimetablePath(sectionId)} className={BUTTON_CLASS}>
              View timetable
            </WorkspaceLink>
          ) : null
        }
      />
      {data ? <SectionDetails data={data} /> : <ClassReadState query={query} loading="Loading the section…" />}
    </>
  )
}

function SectionDetails({ data }: { data: ClassSectionDetails }) {
  return (
    <div className="space-y-6">
      <ClassFacts item={data} />
      <SectionCard title="Subjects" headingId="section-subjects">
        {data.classes.length ? (
          <ClassTable label="Subjects of this section" rows={data.classes} showTeachers />
        ) : (
          <EmptyBlock message="No subjects are offered to this section yet." />
        )}
      </SectionCard>
      <SectionCard title="Students" headingId="section-students">
        <StudentTable label="Students of this section" students={data.students} />
      </SectionCard>
    </div>
  )
}
