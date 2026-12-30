import type { CollegePeriod } from '../../../types/timetable/classTimetables.ts'
import type { OwnClass, OwnDay, OwnTimetable } from '../../../types/timetable/ownTimetable.ts'
import { formatDay } from '../../teaching/teachingLabels.ts'

/** Whose classes they are: a teacher reads which section it is, a student who teaches it. */
export type Viewer = 'teacher' | 'student'

type Column = Omit<CollegePeriod, 'is_break'>

/**
 * The periods to give a column: the college's own, and any that a class of this week
 * still stands in though it has become a break or was taken out since.
 */
export function weekColumns({ periods, days }: Pick<OwnTimetable, 'periods' | 'days'>): Column[] {
  const classes = days.flatMap((day) => day.classes)
  const used = new Set(classes.flatMap((item) => item.period_ids))
  const columns: Column[] = periods.filter((period) => !period.is_break || used.has(period.period_id))
  for (const { period_ids, period_names, starts_at, ends_at } of classes) {
    // The server never joins a period taken out to its neighbours, so its times are the class's.
    const [period_id] = period_ids
    if (period_ids.length > 1 || periods.some((period) => period.period_id === period_id)) continue
    if (!columns.some((column) => column.period_id === period_id))
      columns.push({ period_id, name: period_names[0], starts_at, ends_at })
  }
  return columns.sort((one, other) => one.starts_at.localeCompare(other.starts_at))
}

/** Periods next to each other with the same classes: a practical of two periods is one cell. */
export interface DayCell {
  key: string
  span: number
  starts_at: string
  ends_at: string
  classes: OwnClass[]
}

export function dayCells(day: OwnDay, columns: readonly Column[]): DayCell[] {
  const cells: DayCell[] = []
  for (const { period_id, starts_at, ends_at } of columns) {
    const classes = day.classes.filter((item) => item.period_ids.includes(period_id))
    const before = cells.at(-1)
    if (
      before &&
      classes.length &&
      classes.length === before.classes.length &&
      classes.every((item) => before.classes.includes(item))
    ) {
      before.span += 1
      before.ends_at = ends_at
    } else cells.push({ key: period_id, span: 1, starts_at, ends_at, classes })
  }
  return cells
}

/** Why a week has no timetable at all. */
export function noTimetableText(week: OwnTimetable, viewer: Viewer) {
  if (week.next_starts_on) return `The next timetable starts on ${formatDay(week.next_starts_on)}.`
  if (week.needs_registration)
    return 'You have not finished Semester Registration. Your classes appear here after that, when the timetable is published.'
  return viewer === 'teacher'
    ? 'No timetable has classes of yours this week. They appear here when an administrator or Head of Department publishes the timetable of a section you teach.'
    : 'No timetable has classes of yours this week. They appear here when your college publishes the timetable of your section.'
}

/** Reads again what was left open since another day, so that "today" is today. */
export const isFromAnotherDay = ({ state }: { state: { dataUpdatedAt: number } }) =>
  new Date(state.dataUpdatedAt).toDateString() !== new Date().toDateString()
