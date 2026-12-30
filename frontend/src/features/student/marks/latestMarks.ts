import type { MarkedSubject, OwnMark } from '../../../types/student/myMarks.ts'

export interface LatestMark extends OwnMark {
  subject_name: string
}

/** The marks published last in these subjects, newest first. */
export function latestMarks(subjects: readonly MarkedSubject[], count: number): LatestMark[] {
  return subjects
    .flatMap(({ subject_name, assessments }) => assessments.map((item) => ({ ...item, subject_name })))
    .sort((first, second) => Date.parse(second.published_at) - Date.parse(first.published_at))
    .slice(0, count)
}
