import type { OwnTimetable } from '../../types/timetable/ownTimetable.ts'
import { API_BASE_URL, requestJson } from '../admin/http.ts'

const OWN = `${API_BASE_URL}/v1/my-timetable`
/** The week of a day, or this week by the college's own date. */
const weekOf = (day: string | null) => (day ? `?day=${encodeURIComponent(day)}` : '')

/** The signed-in student's own classes; nobody else's can be asked for. */
export function getMyTimetable(token: string, day: string | null, signal?: AbortSignal): Promise<OwnTimetable> {
  return requestJson('GET', `${OWN}${weekOf(day)}`, token, undefined, signal)
}

/** The classes the signed-in Faculty member teaches. */
export function getMyTeachingTimetable(token: string, day: string | null, signal?: AbortSignal): Promise<OwnTimetable> {
  return requestJson('GET', `${OWN}/teaching${weekOf(day)}`, token, undefined, signal)
}
