import { queryOptions } from '@tanstack/react-query'
import { NAVIGATION_QUERY_POLICY } from '../../lib/queryClient.ts'
import {
  getCollegeSchedule,
  getSectionTimetable,
  getTimetableSections,
} from '../../services/academics/classTimetablesApi.ts'
import { getMyTeachingTimetable } from '../../services/academics/myTimetableApi.ts'
import { verified, type FacultySource } from '../faculty/shared/facultySource.ts'
import { isFromAnotherDay } from './own/ownWeek.ts'

const REFUSAL = 'Timetables are unavailable for this institution.'
/**
 * Shown from memory while it is read again on every visit: teachers, subjects and
 * other sections' timetables change on other pages.
 */
const POLICY = { ...NAVIGATION_QUERY_POLICY, staleTime: 0 } as const

/** The start of every key here. The college day is part of each answer, so a change to it renews them all. */
export const timetablesKey = (source: FacultySource) => ['timetables', source.scope] as const

export function collegeScheduleOptions(source: FacultySource) {
  return queryOptions({
    ...POLICY,
    queryKey: [...timetablesKey(source), 'college-day'],
    queryFn: async ({ signal }) => verified(await getCollegeSchedule(source.token, signal), source, REFUSAL),
  })
}

export function timetableSectionsOptions(source: FacultySource) {
  return queryOptions({
    ...POLICY,
    queryKey: [...timetablesKey(source), 'sections'],
    queryFn: async ({ signal }) => verified(await getTimetableSections(source.token, signal), source, REFUSAL),
  })
}

/** The classes the member teaches in the week of a day, or this week. The dashboard and the page share this week. */
export function teachingWeekOptions(source: FacultySource, day: string | null) {
  return queryOptions({
    ...POLICY,
    refetchOnWindowFocus: isFromAnotherDay,
    queryKey: [...timetablesKey(source), 'teaching', day ?? 'this-week'],
    queryFn: async ({ signal }) => verified(await getMyTeachingTimetable(source.token, day, signal), source, REFUSAL),
  })
}

export function sectionTimetableOptions(source: FacultySource, sectionId: string) {
  return queryOptions({
    ...POLICY,
    queryKey: [...timetablesKey(source), 'section', sectionId],
    queryFn: async ({ signal }) =>
      verified(await getSectionTimetable(source.token, sectionId, signal), source, REFUSAL),
  })
}
