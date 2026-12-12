import type { ClassSectionDetails, MyClasses, SubjectClassDetails } from '../../types/faculty/myClasses.ts'
import { API_BASE_URL, requestJson } from '../admin/http.ts'

/** The signed-in Faculty member's own classes; the server decides which ones open. */
const BASE = `${API_BASE_URL}/v1/my-classes`

export function getMyClasses(token: string, signal?: AbortSignal): Promise<MyClasses> {
  return requestJson('GET', BASE, token, undefined, signal)
}

export function getSubjectClass(token: string, offeringId: string, signal?: AbortSignal): Promise<SubjectClassDetails> {
  return requestJson('GET', `${BASE}/${encodeURIComponent(offeringId)}`, token, undefined, signal)
}

export function getClassSection(token: string, sectionId: string, signal?: AbortSignal): Promise<ClassSectionDetails> {
  return requestJson('GET', `${BASE}/sections/${encodeURIComponent(sectionId)}`, token, undefined, signal)
}
