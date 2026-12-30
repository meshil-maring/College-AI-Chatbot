import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../lib/queryClient.ts'
import { hasPermission } from '../../auth/access/permissions.ts'
import { useAuth } from '../../auth/session/AuthProvider.tsx'
import { EmptyBlock, ErrorBlock, LoadingBlock } from '../shared/SectionState.tsx'
import { subjectTerms } from '../shared/subjectTerms.ts'
import TermSections from '../shared/TermSections.tsx'
import { useAccessDenial } from '../shared/useAccessDenial.ts'
import { useStudentSource, type StudentSource } from '../shared/useStudentSource.ts'
import { myMarksOptions } from './myMarksQueries.ts'
import SubjectMarks from './SubjectMarks.tsx'

/** The signed-in student's own published marks, subject by subject. */
export default function MarksPage() {
  const { user } = useAuth()
  const source = useStudentSource()
  if (!source || !hasPermission(user?.effective_permissions, 'registration.own.read'))
    return <p role="status">Marks are unavailable for this account.</p>
  return <OwnMarks key={source.identity} source={source} />
}

function OwnMarks({ source }: { source: StudentSource }) {
  const query = useQuery(myMarksOptions(source), queryClient)
  useAccessDenial(query.error)
  if (query.isError) return <ErrorBlock message={query.error.message} onRetry={() => void query.refetch()} />
  if (!query.data) return <LoadingBlock label="Loading your marks…" />
  const { subjects, teacher_days: days } = query.data
  if (!subjects.length)
    return <EmptyBlock message="You have no subjects yet. They appear here when you finish Semester Registration." />
  return (
    <div className="space-y-6">
      <p className="max-w-prose text-sm text-muted">
        Your class tests, assignments and practicals, once your teacher publishes the marks. These are not final
        results. An absence counts as 0. If a mark is wrong, tell the teacher within {days} days after it was published;
        after that, only a Head of Department can correct it.
      </p>
      <TermSections terms={subjectTerms(subjects)} name="marks">
        {(subject) => <SubjectMarks key={subject.academic_offering_id} subject={subject} />}
      </TermSections>
    </div>
  )
}
