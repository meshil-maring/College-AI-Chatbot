import { useQuery } from '@tanstack/react-query'
import { queryClient } from '../../../../lib/queryClient.ts'
import type { AssessmentRecord } from '../../../../types/faculty/classMarks.ts'
import { formatMoment } from '../../../attendance/attendanceLabels.ts'
import { KIND_LABEL } from '../../../marks/marksLabels.ts'
import MarkValue from '../../../marks/MarkValue.tsx'
import { Definition, SectionCard } from '../../../student/shared/SectionState.tsx'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import ClassPageHeader from '../../classes/ClassPageHeader.tsx'
import ClassReadState from '../../classes/ClassReadState.tsx'
import { classMarksPath } from '../../classes/classRoutes.ts'
import CorrectionHistory from '../../shared/CorrectionHistory.tsx'
import type { FacultySource } from '../../shared/facultySource.ts'
import { assessmentOptions } from '../marksQueries.ts'
import { averageText, changeNote, marksSubject, marksSummary } from '../marksText.ts'
import AssessmentSettings from './AssessmentSettings.tsx'
import ScoreForm from './ScoreForm.tsx'
import ScoresTable from './ScoresTable.tsx'

/** One test, assignment or practical: its marks, to enter, correct or read, and every correction. */
export default function AssessmentPage({
  source,
  offeringId,
  assessmentId,
}: {
  source: FacultySource
  offeringId: string
  assessmentId: string
}) {
  const query = useQuery(assessmentOptions(source, offeringId, assessmentId), queryClient)
  const data = query.isError ? undefined : query.data
  return (
    <>
      <ClassPageHeader
        title={data ? data.name : 'Marks'}
        description={data && marksSubject(data)}
        back={{ href: classMarksPath(offeringId), label: 'Marks' }}
      />
      {data ? (
        <AssessmentBody key={data.assessment_id} source={source} data={data} />
      ) : (
        <ClassReadState query={query} loading="Loading the marks…" />
      )}
    </>
  )
}

function AssessmentBody({ source, data }: { source: FacultySource; data: AssessmentRecord }) {
  const passMark = data.pass_mark === null ? '' : `, pass mark ${data.pass_mark}`
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Definition
            label={KIND_LABEL[data.kind]}
            value={`${formatDay(data.held_on)}, out of ${data.maximum}${passMark}`}
          />
          <Definition
            label="Status"
            value={
              data.published_at
                ? `Published by ${data.published_by_name}, ${formatMoment(data.published_at)}`
                : 'Draft, not shown to students'
            }
          />
          <Definition label="Marks" value={marksSummary(data)} />
          <Definition label="Class average" value={averageText(data)} />
        </dl>
        <p className="text-xs text-muted">{changeNote(data)}</p>
      </div>
      {data.can_change ? (
        <>
          <ScoreForm source={source} data={data} />
          <AssessmentSettings source={source} data={data} />
        </>
      ) : (
        <SectionCard title="Students" headingId="score-students">
          <ScoresTable students={data.students} />
        </SectionCard>
      )}
      {data.changes.length ? (
        <CorrectionHistory changes={data.changes} showMark={(mark) => <MarkValue mark={mark} />} />
      ) : null}
    </div>
  )
}
