import type {
  CollegeDay,
  CollegePeriod,
  SectionTimetable,
  Timetable,
  TimetableEntry,
  TimetableWeek,
} from '../../../types/timetable/classTimetables.ts'

/** One period of one weekday: a cell of the week. */
export type PeriodPlace = Pick<TimetableEntry, 'weekday' | 'period_id'>
/** A class without its place, so that it can stand in several periods in a row. */
export type CellClass = Omit<TimetableEntry, 'weekday' | 'period_id'>

export const classPeriods = (day: Pick<CollegeDay, 'periods'>) => day.periods.filter((period) => !period.is_break)

export const classesAt = (entries: readonly TimetableEntry[], place: PeriodPlace) =>
  entries.filter((entry) => entry.weekday === place.weekday && entry.period_id === place.period_id)

const classKey = (item: CellClass) => JSON.stringify([item.academic_offering_id, item.room, item.for_group])
const entryKey = (entry: TimetableEntry) => `${entry.weekday}|${entry.period_id}|${classKey(entry)}`
const isSameSet = (one: string[], other: string[]) =>
  one.length === other.length && one.sort().join() === other.sort().join()

export const isSameCell = (one: readonly CellClass[], other: readonly CellClass[]) =>
  isSameSet(one.map(classKey), other.map(classKey))

export const isSameWeek = (one: TimetableWeek, other: TimetableWeek) =>
  one.starts_on === other.starts_on && isSameSet(one.entries.map(entryKey), other.entries.map(entryKey))

/** The week with these classes, and nothing else, in each of the periods. */
export function setCells(
  entries: readonly TimetableEntry[],
  weekday: number,
  periodIds: readonly string[],
  classes: readonly CellClass[],
): TimetableEntry[] {
  const others = entries.filter((entry) => entry.weekday !== weekday || !periodIds.includes(entry.period_id))
  return [...others, ...periodIds.flatMap((period_id) => classes.map((item) => ({ ...item, weekday, period_id })))]
}

/** How many periods in a row, from this one on, hold the same classes: a double period counts 2. */
export function runLength(
  entries: readonly TimetableEntry[],
  place: PeriodPlace,
  periods: readonly CollegePeriod[],
): number {
  const classes = classesAt(entries, place)
  const from = periods.findIndex((period) => period.period_id === place.period_id)
  if (!classes.length) return 1
  const next = periods
    .slice(from + 1)
    .findIndex(({ period_id }) => !isSameCell(classes, classesAt(entries, { ...place, period_id })))
  return next === -1 ? periods.length - from : next + 1
}

/** The days a timetable may start on: in the term, and not before today. */
export function startDays(data: Pick<SectionTimetable, 'today' | 'term_starts_on' | 'term_ends_on'>) {
  const first = data.today > data.term_starts_on ? data.today : data.term_starts_on
  return { first, last: data.term_ends_on }
}

const DAY = 86_400_000
function nextMonday(day: string) {
  const date = new Date(`${day}T00:00:00Z`)
  return new Date(date.getTime() + ((8 - date.getUTCDay()) % 7 || 7) * DAY).toISOString().slice(0, 10)
}

/**
 * The start day offered first. A new version of a timetable in use starts next Monday,
 * so nobody's classes move today; one that has not begun is replaced on its own day.
 */
export function suggestedStart(data: SectionTimetable, from?: Timetable) {
  const { first, last } = startDays(data)
  if (from?.status === 'upcoming') return from.starts_on
  const monday = nextMonday(data.today)
  const isInUse = data.timetables.some((timetable) => timetable.status === 'current')
  return isInUse && monday <= last ? monday : first
}

/** Whether the section still has the subject, and the college the period and the day. */
export function isAvailable(data: SectionTimetable, entry: TimetableEntry) {
  return (
    data.working_days.includes(entry.weekday) &&
    classPeriods(data).some((period) => period.period_id === entry.period_id) &&
    data.subjects.some((item) => item.academic_offering_id === entry.academic_offering_id && item.is_active)
  )
}
