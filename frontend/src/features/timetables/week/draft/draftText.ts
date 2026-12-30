import type { SectionTimetable, TimetableWeek } from '../../../../types/timetable/classTimetables.ts'
import { formatDay } from '../../../teaching/teachingLabels.ts'
import { placeText } from '../clashText.ts'
import { isAvailable, startDays } from '../weekModel.ts'

export const START_FIELD = 'timetable-start'

/** Why the server would refuse to save this week, and the field to go to. */
export function weekProblem(data: SectionTimetable, week: TimetableWeek): { problem: string; field?: string } | null {
  const { first, last } = startDays(data)
  if (week.starts_on < first || week.starts_on > last)
    return { problem: `Choose a start day from ${formatDay(first)} to ${formatDay(last)}.`, field: START_FIELD }
  const gone = week.entries.find((entry) => !isAvailable(data, entry))
  if (!gone) return null
  const subject = data.subjects.find((item) => item.academic_offering_id === gone.academic_offering_id)
  return {
    problem: `${placeText(gone, data.periods)}: ${subject?.subject_name ?? 'this subject'} is no longer available. Change it first.`,
  }
}

/** What publishing does: from when it holds, what it replaces, and what is still missing. */
export function publishText(data: SectionTimetable, week: TimetableWeek, warnings: number) {
  const published = data.timetables.filter((timetable) => timetable.status !== 'draft')
  const replaced = published.filter((timetable) => timetable.starts_on >= week.starts_on)
  const inUse = published.find((timetable) => timetable.status === 'current')
  const without = data.subjects.filter(
    (subject) =>
      subject.is_active && !week.entries.some((entry) => entry.academic_offering_id === subject.academic_offering_id),
  )
  const later = replaced.find((timetable) => timetable.status === 'upcoming')
  return [
    `Teachers and students see it, and it holds from ${formatDay(week.starts_on)}.`,
    inUse &&
      (replaced.includes(inUse)
        ? 'It replaces the timetable in use now.'
        : 'The timetable in use now ends the day before.'),
    later && `It also replaces the one that was to start on ${formatDay(later.starts_on)}.`,
    without.length && `No class yet for ${without.map((subject) => subject.subject_name).join(', ')}.`,
    warnings && `${warnings} ${warnings === 1 ? 'warning does' : 'warnings do'} not stop it.`,
  ]
    .filter(Boolean)
    .join(' ')
}
