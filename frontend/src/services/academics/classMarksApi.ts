import type {
  AssessmentDetails,
  AssessmentRecord,
  ClassMarksOverview,
  MarksSaved,
  MarksToSave,
} from '../../types/faculty/classMarks.ts'
import { API_BASE_URL, requestJson } from '../admin/http.ts'

/** Marks of one class. The server decides who may read or change them, and until when. */
const all = (offeringId: string) => `${API_BASE_URL}/v1/my-classes/${encodeURIComponent(offeringId)}/assessments`
const one = (offeringId: string, assessmentId: string) => `${all(offeringId)}/${encodeURIComponent(assessmentId)}`

export function getClassMarks(token: string, offeringId: string, signal?: AbortSignal): Promise<ClassMarksOverview> {
  return requestJson('GET', all(offeringId), token, undefined, signal)
}

export function getAssessment(
  token: string,
  offeringId: string,
  assessmentId: string,
  signal?: AbortSignal,
): Promise<AssessmentRecord> {
  return requestJson('GET', one(offeringId, assessmentId), token, undefined, signal)
}

export function addAssessment(token: string, offeringId: string, details: AssessmentDetails): Promise<MarksSaved> {
  return requestJson('POST', all(offeringId), token, details)
}

export function changeAssessment(
  token: string,
  offeringId: string,
  assessmentId: string,
  body: AssessmentDetails & { version: number },
): Promise<MarksSaved> {
  return requestJson('PATCH', one(offeringId, assessmentId), token, body)
}

export function saveMarks(
  token: string,
  offeringId: string,
  assessmentId: string,
  body: MarksToSave,
): Promise<MarksSaved> {
  return requestJson('PATCH', `${one(offeringId, assessmentId)}/marks`, token, body)
}

export function publishAssessment(
  token: string,
  offeringId: string,
  assessmentId: string,
  version: number,
): Promise<MarksSaved> {
  return requestJson('POST', `${one(offeringId, assessmentId)}/publish`, token, { version })
}

export function removeAssessment(
  token: string,
  offeringId: string,
  assessmentId: string,
  version: number,
): Promise<MarksSaved> {
  return requestJson('DELETE', `${one(offeringId, assessmentId)}?version=${version}`, token)
}
