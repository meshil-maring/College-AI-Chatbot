import type {
  CollegePeriod,
  Timetable,
  TimetableClash,
  TimetableEntry,
  TimetableSubject,
} from '../../../types/timetable/classTimetables.ts'
import { formatDay } from '../../teaching/teachingLabels.ts'
import { weekdayName } from '../timetableText.ts'
import { classesAt, isSameCell, type PeriodPlace } from './weekModel.ts'

export const placeText = (place: PeriodPlace, periods: readonly CollegePeriod[]) =>
  `${weekdayName(place.weekday)}, ${periods.find((period) => period.period_id === place.period_id)?.name ?? 'a period'}`

/**
 * The clashes found at the last save that may still hold: the server looks again when
 * the week is saved, so one whose period has changed since is left out until then.
 */
export function openClashes(draft: Timetable | null, entries: readonly TimetableEntry[]) {
  return (draft?.clashes ?? []).filter((clash) =>
    isSameCell(classesAt(entries, clash), classesAt(draft!.entries, clash)),
  )
}

export const clashCount = (count: number) => `${count} ${count === 1 ? 'clash' : 'clashes'}`

/** What does not fit, in one or two sentences. */
export function clashText(clash: TimetableClash, subjects: readonly TimetableSubject[]) {
  const subject = subjects.find((item) => item.academic_offering_id === clash.academic_offering_id)
  const name = subject?.subject_name ?? 'This subject'
  const other = clash.other
  const isHere = subjects.some((item) => item.academic_offering_id === other?.academic_offering_id)
  const elsewhere = other && `${other.subject_name} in ${other.batch_name} · ${other.section_name}`
  const first = clash.first_day ? ` First on ${formatDay(clash.first_day)}.` : ''
  switch (clash.kind) {
    case 'unavailable':
      return `This section no longer has ${name}, or the college has no class at this time.`
    case 'section':
      return `${name} and ${other?.subject_name} are at the same time. Only optional subjects, or classes for a part of the section, can share a period.`
    case 'teacher': {
      if (isHere) return `${clash.teacher_name} teaches both ${name} and ${other?.subject_name}.`
      const combined =
        other?.subject_code === subject?.subject_code ? ' If it is one combined class, give both the same room.' : ''
      return `${clash.teacher_name} also teaches ${elsewhere}.${first}${combined}`
    }
    case 'room':
      return isHere
        ? `${name} and ${other?.subject_name} are both in the room ${clash.room}.`
        : `The room ${clash.room} is also used for ${elsewhere}.${first}`
    case 'students': {
      const count = clash.student_count ?? 0
      return `${count} ${count === 1 ? 'student takes' : 'students take'} both ${name} and ${other?.subject_name}.`
    }
  }
}
