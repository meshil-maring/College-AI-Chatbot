import type { MyAttendance, MySubjectAttendance } from '../../types/attendance.ts'
import { API_BASE_URL, requestJson } from '../admin/http.ts'

/** The signed-in student's own attendance; nobody else's can be asked for. */
const BASE = `${API_BASE_URL}/v1/my-attendance`

export function getMyAttendance(token: string, signal?: AbortSignal): Promise<MyAttendance> {
  return requestJson('GET', BASE, token, undefined, signal)
}

export function getMySubjectAttendance(
  token: string,
  offeringId: string,
  signal?: AbortSignal,
): Promise<MySubjectAttendance> {
  return requestJson('GET', `${BASE}/${encodeURIComponent(offeringId)}`, token, undefined, signal)
}
