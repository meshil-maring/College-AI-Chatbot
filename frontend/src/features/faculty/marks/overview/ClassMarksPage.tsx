import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { queryClient } from '../../../../lib/queryClient.ts'
import type { ClassMarksOverview } from '../../../../types/faculty/classMarks.ts'
import { PRIMARY_BUTTON_CLASS } from '../../../admin/staff-faculty/StaffFacultyUI.tsx'
import { Definition, EmptyBlock, SectionCard } from '../../../student/shared/SectionState.tsx'
import WorkspaceLink from '../../../workspace/WorkspaceLink.tsx'
import { classPlacement, peopleList } from '../../classes/classLabels.ts'
import ClassPageHeader from '../../classes/ClassPageHeader.tsx'
import ClassReadState from '../../classes/ClassReadState.tsx'
import { newAssessmentPath, subjectClassPath } from '../../classes/classRoutes.ts'
import type { FacultySource } from '../../shared/facultySource.ts'
import { classMarksOptions } from '../marksQueries.ts'
import { accessNote, notYetOpen } from '../marksText.ts'
import AssessmentsTable from './AssessmentsTable.tsx'
import StudentTotalsTable from './StudentTotalsTable.tsx'

/** The marks of one subject class: every test and assignment, and each student's total. */
export default function ClassMarksPage({ source, offeringId }: { source: FacultySource; offeringId: string }) {
  const query = useQuery(classMarksOptions(source, offeringId), queryClient)
  const data = query.isError ? undefined : query.data
  return (
    <>
      <ClassPageHeader
        title={data ? `Marks: ${data.subject_name}` : 'Marks'}
        description={data && `${data.subject_code} · ${classPlacement(data)}`}
        back={{ href: subjectClassPath(offeringId), label: 'Class' }}
        actions={
          data?.is_teacher && !notYetOpen(data) ? (
            <WorkspaceLink href={newAssessmentPath(offeringId)} className={PRIMARY_BUTTON_CLASS}>
              <Plus aria-hidden="true" className="size-4" />
              New test or assignment
            </WorkspaceLink>
          ) : null
        }
      />
      {data ? <MarksDetails data={data} /> : <ClassReadState query={query} loading="Loading marks…" />}
    </>
  )
}

function MarksDetails({ data }: { data: ClassMarksOverview }) {
  const published = data.assessments.filter((item) => item.published_at).length
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <dl className="grid gap-3 sm:grid-cols-3">
          <Definition label="Teacher" value={peopleList(data.teacher_names) || 'No teacher assigned'} />
          <Definition label="Published" value={published || 'None yet'} />
          <Definition label="Drafts" value={data.assessments.length - published || 'None'} />
        </dl>
        <p className="text-xs text-muted">{accessNote(data)}</p>
      </div>
      <SectionCard title="Tests and assignments" headingId="class-assessments">
        {data.assessments.length ? (
          <AssessmentsTable offeringId={data.academic_offering_id} assessments={data.assessments} />
        ) : (
          <EmptyBlock
            message={(data.is_teacher && notYetOpen(data)) || 'No test, assignment or practical has been added yet.'}
          />
        )}
      </SectionCard>
      <SectionCard title="Students" headingId="marks-students">
        <p className="mb-3 max-w-prose text-sm text-muted">
          The total adds up the published marks. An absence counts as 0. A test without a mark for a student is left out
          of their total.
        </p>
        <StudentTotalsTable students={data.students} />
      </SectionCard>
    </div>
  )
}
