import type {
  AttendanceSaved,
  ClassMarkCorrections,
  ClassMarks,
  ClassRegister,
  MarkedClassDetails,
} from '../../types/attendance.ts'
import { API_BASE_URL, requestJson } from '../admin/http.ts'

/** Attendance of one class. The server decides who may read or change it, and for which days. */
const register = (offeringId: string) => `${API_BASE_URL}/v1/my-classes/${encodeURIComponent(offeringId)}/attendance`
const held = (offeringId: string, sessionId: string) => `${register(offeringId)}/${encodeURIComponent(sessionId)}`

export function getClassRegister(token: string, offeringId: string, signal?: AbortSignal): Promise<ClassRegister> {
  return requestJson('GET', register(offeringId), token, undefined, signal)
}

export function getMarkedClass(
  token: string,
  offeringId: string,
  sessionId: string,
  signal?: AbortSignal,
): Promise<MarkedClassDetails> {
  return requestJson('GET', held(offeringId, sessionId), token, undefined, signal)
}

export function markClass(token: string, offeringId: string, body: ClassMarks): Promise<AttendanceSaved> {
  return requestJson('POST', register(offeringId), token, body)
}

export function correctClass(
  token: string,
  offeringId: string,
  sessionId: string,
  body: ClassMarkCorrections,
): Promise<AttendanceSaved> {
  return requestJson('PATCH', held(offeringId, sessionId), token, body)
}

export function removeClass(
  token: string,
  offeringId: string,
  sessionId: string,
  version: number,
): Promise<AttendanceSaved> {
  return requestJson('DELETE', `${held(offeringId, sessionId)}?version=${version}`, token)
}
