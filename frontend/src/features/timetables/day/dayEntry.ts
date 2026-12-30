import type { CollegeDay, ScheduleToSave } from '../../../types/timetable/classTimetables.ts'

/** One period as it is typed. The key keeps a new row in its place until it is saved. */
export interface PeriodRow {
  key: string
  period_id: string | null
  name: string
  starts_at: string
  ends_at: string
  is_break: boolean
}
export interface DayEntry {
  time_zone: string
  working_days: number[]
  periods: PeriodRow[]
}
export type DayToSave = Omit<ScheduleToSave, 'version'>

export const dayEntry = ({ time_zone, working_days, periods }: CollegeDay): DayEntry => ({
  time_zone,
  working_days,
  periods: periods.map((period) => ({ ...period, key: period.period_id })),
})

const SUGGESTED = [
  ['Period 1', '09:00', '09:50'],
  ['Period 2', '09:50', '10:40'],
  ['Short break', '10:40', '10:55'],
  ['Period 3', '10:55', '11:45'],
  ['Period 4', '11:45', '12:35'],
  ['Lunch', '12:35', '13:20'],
  ['Period 5', '13:20', '14:10'],
  ['Period 6', '14:10', '15:00'],
]

/** A usual college day, Monday to Saturday, to change before the first save. */
export const suggestedDay = (timeZone: string): DayEntry => ({
  time_zone: timeZone,
  working_days: [1, 2, 3, 4, 5, 6],
  periods: SUGGESTED.map(([name, starts_at, ends_at]) => ({
    key: name,
    period_id: null,
    name,
    starts_at,
    ends_at,
    is_break: !name.startsWith('Period'),
  })),
})

const byTime = (rows: readonly PeriodRow[]) => [...rows].sort((a, b) => a.starts_at.localeCompare(b.starts_at))

const toSave = (entry: DayEntry): DayToSave => ({
  time_zone: entry.time_zone,
  working_days: [...entry.working_days].sort((a, b) => a - b),
  periods: byTime(entry.periods).map(({ key: _key, ...period }) => ({ ...period, name: period.name.trim() })),
})

/** Whether both are saved the same way. */
export function isSameDay(one: DayEntry, other: DayEntry) {
  const [a, b] = [toSave(one), toSave(other)]
  return (
    a.time_zone === b.time_zone &&
    a.working_days.join() === b.working_days.join() &&
    a.periods.length === b.periods.length &&
    a.periods.every((period, index) => {
      const same = b.periods[index]
      return (Object.keys(period) as (keyof typeof period)[]).every((field) => period[field] === same[field])
    })
  )
}

const LONGEST_DAY = 23 * 60 + 59
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
const clock = (total: number) =>
  `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`

let added = 0
/** The next period: it follows the last one and is as long as the last class. */
export function nextPeriod(rows: readonly PeriodRow[]): PeriodRow {
  const timed = byTime(rows).filter((row) => row.starts_at && row.ends_at > row.starts_at)
  const lastClass = timed.filter((row) => !row.is_break).at(-1)
  const length = lastClass ? minutes(lastClass.ends_at) - minutes(lastClass.starts_at) : 50
  const start = timed.at(-1)?.ends_at ?? '09:00'
  return {
    key: `new-${++added}`,
    period_id: null,
    name: `Period ${rows.filter((row) => !row.is_break).length + 1}`,
    starts_at: start,
    ends_at: clock(Math.min(minutes(start) + length, LONGEST_DAY)),
    is_break: false,
  }
}

/** The field to go to: a row's input is named after the row and what it holds. */
export const fieldName = (row: Pick<PeriodRow, 'key'>, field: 'name' | 'starts_at' | 'ends_at') => `${field}:${row.key}`

type DayProblem = { problem: string; field?: string }

/** What to save, or the first thing that is wrong. The server checks it all again. */
export function readDay(entry: DayEntry): { day: DayToSave } | DayProblem {
  if (!entry.working_days.length) return { problem: 'Choose at least one working day.', field: 'working-day' }
  for (const row of entry.periods) {
    if (!row.name.trim()) return { problem: 'Give every period a name.', field: fieldName(row, 'name') }
    if (!row.starts_at || !row.ends_at) {
      const field = fieldName(row, row.starts_at ? 'ends_at' : 'starts_at')
      return { problem: `Enter when ${row.name.trim()} starts and ends.`, field }
    }
    if (row.ends_at <= row.starts_at)
      return { problem: `${row.name.trim()} must end after it starts.`, field: fieldName(row, 'ends_at') }
  }
  const day = toSave(entry)
  const ordered = byTime(entry.periods)
  const overlapping = ordered.findIndex((row, index) => index > 0 && row.starts_at < ordered[index - 1].ends_at)
  if (overlapping > 0) {
    const [before, row] = [ordered[overlapping - 1], ordered[overlapping]]
    return {
      problem: `${row.name.trim()} starts before ${before.name.trim()} ends.`,
      field: fieldName(row, 'starts_at'),
    }
  }
  if (!day.periods.some((period) => !period.is_break)) return { problem: 'Add at least one period for classes.' }
  return { day }
}
