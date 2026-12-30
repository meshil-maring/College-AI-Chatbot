import type { AssessmentKind, Mark } from '../../types/faculty/classMarks.ts'

/** What teachers and students both read about a mark. */
export const KINDS: readonly AssessmentKind[] = ['test', 'assignment', 'practical']
export const KIND_LABEL: Record<AssessmentKind, string> = {
  test: 'Class test',
  assignment: 'Assignment',
  practical: 'Practical',
}

/** "17.5", "Absent" or "No mark" */
export function markText(mark: Mark) {
  if (mark === null) return 'No mark'
  return mark === 'absent' ? 'Absent' : String(mark)
}
