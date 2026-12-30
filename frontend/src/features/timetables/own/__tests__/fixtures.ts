import { addDays, weekStart } from '../../../../lib/days.ts'
import type { CollegePeriod } from '../../../../types/timetable/classTimetables.ts'
import type { OwnClass, OwnTimetable } from '../../../../types/timetable/ownTimetable.ts'

/** A Wednesday. */
export const TODAY = '2026-12-16'

export const period = (period_id: string, starts_at: string, ends_at: string, is_break = false): CollegePeriod => ({
  period_id,
  name: is_break ? 'Lunch' : `Period ${period_id.slice(1)}`,
  starts_at,
  ends_at,
  is_break,
})
export const PERIODS = [
  period('p1', '09:00', '10:00'),
  period('p2', '10:00', '11:00'),
  period('lunch', '11:00', '11:30', true),
  period('p3', '11:30', '12:30'),
]

/** A class in these periods, which follow each other directly. */
export function ownClass(name: string, periodIds: string[], changes: Partial<OwnClass> = {}): OwnClass {
  const periods = PERIODS.filter((item) => periodIds.includes(item.period_id))
  return {
    academic_offering_id: name.toLowerCase(),
    subject_code: name.slice(0, 3).toUpperCase(),
    subject_name: name,
    section_name: 'Section A',
    batch_name: 'CSE 2026',
    room: null,
    for_group: false,
    period_ids: periodIds,
    period_names: periods.map((item) => item.name),
    starts_at: periods[0]?.starts_at ?? '16:00',
    ends_at: periods.at(-1)?.ends_at ?? '17:00',
    teacher_names: [`${name} Teacher`],
    ...changes,
  }
}

/** The week of a day, with classes and holidays by weekday; Monday to Friday are working days. */
export function ownTimetable(
  classes: Record<number, OwnClass[]> = {},
  {
    day = TODAY,
    holidays = {},
    ...changes
  }: Partial<OwnTimetable> & { day?: string; holidays?: Record<number, string> } = {},
): OwnTimetable {
  const monday = weekStart(day)
  return {
    institution_id: 'tenant-1',
    time_zone: 'Asia/Kolkata',
    today: TODAY,
    working_days: [1, 2, 3, 4, 5],
    periods: PERIODS,
    has_timetable: true,
    next_starts_on: null,
    days: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      day: addDays(monday, weekday - 1),
      weekday,
      holiday: holidays[weekday] ?? null,
      is_working_day: weekday <= 5,
      classes: classes[weekday] ?? [],
    })),
    ...changes,
  }
}
/** A week no published timetable has classes in. */
export const noTimetable = (changes: Partial<OwnTimetable> = {}) =>
  ownTimetable({}, { has_timetable: false, ...changes })
