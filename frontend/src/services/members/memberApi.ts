import type { OwnMemberProfile } from '../../types/faculty/ownProfile.ts'
import type { StudentNoticeList } from '../../types/student.ts'
import { API_BASE_URL, requestJson } from '../admin/http.ts'

/** The signed-in Faculty member's own reads; the server decides who they are. */
const BASE = `${API_BASE_URL}/v1/members/me`

export function getOwnProfile(token: string, signal?: AbortSignal): Promise<OwnMemberProfile> {
  return requestJson('GET', `${BASE}/profile`, token, undefined, signal)
}

/** Published notices of the member's institution: pinned first, then newest. At most 20. */
export function getMemberNotices(token: string, limit: number, signal?: AbortSignal): Promise<StudentNoticeList> {
  return requestJson('GET', `${BASE}/notices?limit=${limit}`, token, undefined, signal)
}
