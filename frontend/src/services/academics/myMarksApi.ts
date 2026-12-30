import type { MyMarks } from '../../types/student/myMarks.ts'
import { API_BASE_URL, requestJson } from '../admin/http.ts'

/** The signed-in student's own published marks; nobody else's can be asked for. */
export function getMyMarks(token: string, signal?: AbortSignal): Promise<MyMarks> {
  return requestJson('GET', `${API_BASE_URL}/v1/my-marks`, token, undefined, signal)
}
