import type { Assessment, AssessmentKind, Mark, MarksClass, StudentTotal } from '../../../types/faculty/classMarks.ts'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { classPlacement } from '../classes/classLabels.ts'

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

/** "Programming (CS101) · CSE 2026 · Section A · Semester 1 · Odd Term 2026-27" */
export const marksSubject = (item: MarksClass) =>
  `${item.subject_name} (${item.subject_code}) · ${classPlacement(item)}`

/** "38 marked · 2 absent · 3 below the pass mark · 1 without a mark" */
export function marksSummary(item: Assessment) {
  // The server counts an absence as 0, so below any pass mark; here it is said once.
  const below = item.below_pass_count && item.below_pass_count - item.absent_count
  const parts = [
    item.scored_count && `${item.scored_count} marked`,
    item.absent_count && `${item.absent_count} absent`,
    below && `${below} below the pass mark`,
    item.missing_count && `${item.missing_count} without a mark`,
  ]
  return parts.filter(Boolean).join(' · ') || 'No marks yet'
}

/** "14.25 of 20", of the students who took part. */
export const averageText = (item: Assessment) => (item.average === null ? '—' : `${item.average} of ${item.maximum}`)

/** "29.5 of 50" */
export const totalText = (item: Pick<StudentTotal, 'marked_count' | 'total' | 'total_maximum'>) =>
  item.marked_count ? `${item.total} of ${item.total_maximum}` : 'No published marks'

/** Why a teacher cannot add one yet; null once the term has started. */
export const notYetOpen = (item: MarksClass) =>
  item.held_from > item.held_until
    ? `You can add one from the first day of the term, ${formatDay(item.held_from)}.`
    : null

/** What the viewer may do with the marks of this class. */
export function accessNote(item: MarksClass) {
  const head = 'As Head of Department you can correct published marks at any time.'
  if (item.is_teacher)
    return `Students see marks only after you publish them. ${
      item.is_head
        ? head
        : `You can correct them for ${item.teacher_days} days after that. Later, only a Head of Department can.`
    }`
  if (item.is_head) return `${head} Only the subject teacher adds and publishes them.`
  return 'You can see these marks. Only the subject teacher or a Head of Department can change them.'
}

/** Who may change this one now, and until when. */
export function changeNote(item: MarksClass & Assessment) {
  if (!item.published_at)
    return item.can_change
      ? 'This is a draft. Students do not see it until you publish it.'
      : 'This is a draft. Only the subject teacher can change it, and students do not see it.'
  if (item.is_head) return 'As Head of Department you can correct these marks at any time.'
  const lastDay = formatDay(item.teacher_until)
  if (item.can_change) return `You can correct these marks until ${lastDay}. After that, only a Head of Department can.`
  return item.is_teacher
    ? `You could correct these marks until ${lastDay}. A Head of Department can still correct them.`
    : 'Only the subject teacher or a Head of Department can change these marks.'
}
