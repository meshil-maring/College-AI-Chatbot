import { useId } from 'react'
import type { MarkedSubject, OwnMark } from '../../../types/student/myMarks.ts'
import { KIND_LABEL } from '../../marks/marksLabels.ts'
import MarkValue from '../../marks/MarkValue.tsx'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { formatDate } from '../shared/studentFormat.ts'
import SubjectTitle from '../shared/SubjectTitle.tsx'

/** "Class test · Dec 10, 2026 · Pass mark 8 · Published Dec 12, 2026" */
const about = (item: OwnMark) =>
  [
    KIND_LABEL[item.kind],
    formatDay(item.held_on),
    item.pass_mark !== null && `Pass mark ${item.pass_mark}`,
    `Published ${formatDate(item.published_at)}`,
  ]
    .filter(Boolean)
    .join(' · ')

/** One subject: the student's total, and every published mark that adds up to it. */
export default function SubjectMarks({ subject }: { subject: MarkedSubject }) {
  const id = useId()
  return (
    <li className="py-4 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <SubjectTitle id={id} subject={subject} />
        {subject.assessments.length ? (
          <p className="text-sm text-muted">
            Total{' '}
            <span className="font-semibold tabular-nums text-content">
              {subject.total} of {subject.total_maximum}
            </span>
          </p>
        ) : (
          <p className="text-sm text-muted">No marks published yet</p>
        )}
      </div>
      {subject.assessments.length ? (
        <ul aria-labelledby={id} className="mt-3 divide-y divide-line rounded-lg border border-line">
          {subject.assessments.map((item) => (
            <li
              key={item.assessment_id}
              className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-3 py-2 text-sm"
            >
              <div className="min-w-0 flex-1 basis-56">
                <p className="break-words text-content">{item.name}</p>
                <p className="text-xs break-words text-muted">{about(item)}</p>
              </div>
              <MarkValue mark={item.mark} maximum={item.maximum} isBelowPass={item.is_below_pass} />
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  )
}
