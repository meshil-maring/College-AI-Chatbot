import type {
  CollegeSchedule,
  HolidayDetails,
  ScheduleToSave,
  SectionTimetable,
  TimetableSaved,
  TimetableSections,
  TimetableWeek,
} from '../../types/timetable/classTimetables.ts'
import { API_BASE_URL, requestJson } from '../admin/http.ts'

/** The college day and the timetables of class sections. The server decides who may read or change them. */
const SCHEDULE = `${API_BASE_URL}/v1/college-schedule`
const TIMETABLES = `${API_BASE_URL}/v1/class-timetables`
const one = (sectionId: string) => `${TIMETABLES}/${encodeURIComponent(sectionId)}`

export function getCollegeSchedule(token: string, signal?: AbortSignal): Promise<CollegeSchedule> {
  return requestJson('GET', SCHEDULE, token, undefined, signal)
}

export function saveCollegeSchedule(
  token: string,
  body: ScheduleToSave,
): Promise<{ institution_id: string; schedule_version: number }> {
  return requestJson('PUT', SCHEDULE, token, body)
}

type HolidaySaved = Promise<{ institution_id: string; holiday_id: string }>

export function addHoliday(token: string, body: HolidayDetails): HolidaySaved {
  return requestJson('POST', `${SCHEDULE}/holidays`, token, body)
}

export function removeHoliday(token: string, holidayId: string): HolidaySaved {
  return requestJson('DELETE', `${SCHEDULE}/holidays/${encodeURIComponent(holidayId)}`, token)
}

export function getTimetableSections(token: string, signal?: AbortSignal): Promise<TimetableSections> {
  return requestJson('GET', TIMETABLES, token, undefined, signal)
}

export function getSectionTimetable(token: string, sectionId: string, signal?: AbortSignal): Promise<SectionTimetable> {
  return requestJson('GET', one(sectionId), token, undefined, signal)
}

/** Saves the whole week as the section's draft. */
export function saveDraft(
  token: string,
  sectionId: string,
  body: TimetableWeek & { version: number },
): Promise<TimetableSaved> {
  return requestJson('PUT', `${one(sectionId)}/draft`, token, body)
}

export function publishTimetable(token: string, sectionId: string, version: number): Promise<TimetableSaved> {
  return requestJson('POST', `${one(sectionId)}/publish`, token, { version })
}

/** Discards the draft, or withdraws a published timetable that has not begun. */
export function removeTimetable(
  token: string,
  sectionId: string,
  timetableId: string,
  version: number,
): Promise<TimetableSaved> {
  return requestJson('DELETE', `${one(sectionId)}/${encodeURIComponent(timetableId)}?version=${version}`, token)
}
