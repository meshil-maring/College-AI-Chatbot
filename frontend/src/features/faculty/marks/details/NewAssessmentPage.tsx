import { useQuery } from '@tanstack/react-query'
import { navigateTo } from '../../../../lib/navigation.ts'
import { queryClient } from '../../../../lib/queryClient.ts'
import { addAssessment } from '../../../../services/academics/classMarksApi.ts'
import type { AssessmentDetails, ClassMarksOverview } from '../../../../types/faculty/classMarks.ts'
import { EmptyBlock, SectionCard } from '../../../student/shared/SectionState.tsx'
import ClassPageHeader from '../../classes/ClassPageHeader.tsx'
import ClassReadState from '../../classes/ClassReadState.tsx'
import { assessmentPath, classMarksPath } from '../../classes/classRoutes.ts'
import type { FacultySource } from '../../shared/facultySource.ts'
import { classMarksOptions } from '../marksQueries.ts'
import { accessNote, marksSubject, notYetOpen } from '../marksText.ts'
import { useMarksChange } from '../useMarksChange.ts'
import DetailsForm from './DetailsForm.tsx'

/** Adds a test, assignment or practical as a draft, then opens it to enter the marks. */
export default function NewAssessmentPage({ source, offeringId }: { source: FacultySource; offeringId: string }) {
  const query = useQuery(classMarksOptions(source, offeringId), queryClient)
  const data = query.isError ? undefined : query.data
  const body = () => {
    if (!data) return <ClassReadState query={query} loading="Loading the class…" />
    if (!data.is_teacher) return <EmptyBlock message={accessNote(data)} />
    const notYet = notYetOpen(data)
    if (notYet) return <EmptyBlock message={notYet} />
    return <NewAssessment source={source} data={data} />
  }
  return (
    <>
      <ClassPageHeader
        title="New test or assignment"
        description={data && marksSubject(data)}
        back={{ href: classMarksPath(offeringId), label: 'Marks' }}
      />
      {body()}
    </>
  )
}

function NewAssessment({ source, data }: { source: FacultySource; data: ClassMarksOverview }) {
  const offeringId = data.academic_offering_id
  const change = useMarksChange({
    source,
    offeringId,
    send: (details: AssessmentDetails) => addAssessment(source.token, offeringId, details),
    saved: 'Saved as a draft',
    failed: 'It was not saved',
  })
  return (
    <SectionCard title="Details" headingId="new-assessment">
      <p className="mb-4 max-w-prose text-sm text-muted">
        You enter the marks next. Students see nothing until you publish them.
      </p>
      <DetailsForm
        days={data}
        submit="Save and enter marks"
        isSending={change.isSending}
        error={change.error?.message ?? null}
        onSubmit={(details) =>
          change.send(details, (saved) =>
            navigateTo(assessmentPath(offeringId, saved.assessment_id), { replace: true }),
          )
        }
      />
    </SectionCard>
  )
}
