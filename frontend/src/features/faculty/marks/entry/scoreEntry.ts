import type { AssessedStudent, AssessmentRecord, Mark } from '../../../../types/faculty/classMarks.ts'
import { markText } from '../../../marks/marksLabels.ts'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import { readNumber } from '../numbers.ts'

/** What is typed for a student: a number, nothing, or the word "absent" for the Absent box. */
export const ABSENT = 'absent'
export type Entries = Readonly<Record<string, string>>

export interface ScoreRowData extends AssessedStudent {
  /** What the row shows: the entry, or the saved mark. */
  text: string
  /** The mark the text stands for; undefined when it is not one. */
  entered: Mark | undefined
  isChanged: boolean
  /** Publishing, or saving a published one, needs a mark here. */
  required: boolean
  note?: string
}

const textOf = (mark: Mark) => (mark === null ? '' : String(mark))

function readMark(text: string, maximum: number): Mark | undefined {
  if (text === ABSENT) return ABSENT
  if (!text.trim()) return null
  const score = readNumber(text)
  return score === null || score > maximum ? undefined : score
}

/**
 * Every student with what is entered for them. In a draft any mark may still be
 * empty. A published mark stays, except for someone who joined after that day.
 */
export function scoreRows(data: AssessmentRecord, entries: Entries): ScoreRowData[] {
  return data.students.map((student) => {
    const text = entries[student.student_id] ?? textOf(student.mark)
    const entered = readMark(text, data.maximum)
    const isChanged = entered !== student.mark
    const joinedLater = Boolean(student.joined_on && student.joined_on > data.held_on)
    const required = data.published_at ? student.mark !== null && !joinedLater : student.in_class && !joinedLater
    const about = student.in_class ? joinedLater && `Joined ${formatDay(student.joined_on)}` : 'No longer in this class'
    const before = isChanged && student.mark !== null && `Was ${markText(student.mark).toLowerCase()}`
    return { ...student, text, entered, isChanged, required, note: [about, before].filter(Boolean).join(' · ') }
  })
}

/** An absence is shown as one, not as a low mark. */
export const isBelowPass = (mark: Mark | undefined, passMark: number | null) =>
  passMark !== null && typeof mark === 'number' && mark < passMark

/** The changed marks, as they are sent. */
export const marksToSend = (rows: readonly ScoreRowData[]): Record<string, Mark> =>
  Object.fromEntries(rows.flatMap((row) => (row.isChanged ? [[row.student_id, row.entered ?? null]] : [])))
