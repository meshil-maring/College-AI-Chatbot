import type { TimetableSubject } from '../../../../types/timetable/classTimetables.ts'
import type { CellClass } from '../weekModel.ts'

/** One class of a period as it is typed. The key keeps rows apart while a subject is still to be chosen. */
export interface ClassRow {
  key: number
  academic_offering_id: string
  room: string
  for_group: boolean
}

let added = 0
export const emptyRow = (): ClassRow => ({ key: ++added, academic_offering_id: '', room: '', for_group: false })

/** The classes that are there, or one row to begin with. */
export const cellRows = (classes: readonly CellClass[]): ClassRow[] =>
  classes.length
    ? classes.map(({ academic_offering_id, room, for_group }) => ({
        key: ++added,
        academic_offering_id,
        room: room ?? '',
        for_group,
      }))
    : [emptyRow()]

/** The classes to put in the period, or what is wrong and in which row. */
export function readRows(
  rows: readonly ClassRow[],
  subjects: readonly TimetableSubject[],
): { classes: CellClass[] } | { problem: string; key: number } {
  for (const row of rows) {
    const subject = subjects.find((item) => item.academic_offering_id === row.academic_offering_id)
    if (!row.academic_offering_id) return { problem: 'Choose a subject, or remove it.', key: row.key }
    if (!subject?.is_active)
      return { problem: 'This section no longer has this subject. Choose another one, or remove it.', key: row.key }
  }
  return {
    classes: rows.map(({ academic_offering_id, room, for_group }) => ({
      academic_offering_id,
      room: room.trim() || null,
      for_group,
    })),
  }
}

/** Whether the whole section would have to be in two classes at once; the server refuses to publish that. */
export function isDoubleBooked(rows: readonly ClassRow[], subjects: readonly TimetableSubject[]) {
  const chosen = rows.filter((row) => row.academic_offering_id)
  const needsEveryone = (row: ClassRow) =>
    !row.for_group &&
    subjects.some((item) => item.academic_offering_id === row.academic_offering_id && item.is_required)
  return chosen.length > 1 && chosen.some(needsEveryone)
}
