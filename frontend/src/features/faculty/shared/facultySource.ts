import { useAuth } from '../../auth/session/AuthProvider.tsx'

/** Whose records are read, and with which credential. Only `scope` enters a cache key. */
export interface FacultySource {
  scope: string
  institutionId: string
  token: string
}

/** The signed-in Faculty member, or null while the account cannot read anything. */
export function useFacultySource(): FacultySource | null {
  const { user, role, accessToken, sessionGeneration } = useAuth()
  if (!user?.institution_id || !accessToken) return null
  return {
    scope: JSON.stringify([
      sessionGeneration ?? 0,
      user.user_id,
      user.institution_id,
      role,
      [...(user.effective_permissions ?? [])].sort(),
    ]),
    institutionId: user.institution_id,
    token: accessToken,
  }
}

/** Refuse a response that belongs to another institution. */
export function verified<T extends { institution_id: string }>(result: T, source: FacultySource, refusal: string): T {
  if (result.institution_id !== source.institutionId) throw new Error(refusal)
  return result
}
