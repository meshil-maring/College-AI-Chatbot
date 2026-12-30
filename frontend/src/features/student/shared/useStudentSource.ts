import { useAuth } from '../../auth/session/AuthProvider.tsx'

/** The signed-in student behind an academic read. */
export interface StudentSource {
  /** Names the session, account, institution and grants; part of every query key. The token never is. */
  identity: string
  institutionId: string
  token: string
}

/** Records of another institution are refused with that message. */
export function verified<Result extends { institution_id: string }>(
  result: Result,
  { institutionId }: StudentSource,
  refusal: string,
) {
  if (result.institution_id !== institutionId) throw new Error(refusal)
  return result
}

/** Null when nobody is signed in as a student of an institution. */
export function useStudentSource(): StudentSource | null {
  const { accessToken, user, role, sessionGeneration } = useAuth()
  if (!accessToken || !user?.institution_id || role !== 'student') return null
  const identity = JSON.stringify([
    sessionGeneration ?? 0,
    user.user_id,
    user.institution_id,
    role,
    [...(user.effective_permissions ?? [])].sort(),
  ])
  return { identity, institutionId: user.institution_id, token: accessToken }
}
