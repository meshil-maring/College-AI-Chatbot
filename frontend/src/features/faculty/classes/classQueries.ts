import { queryOptions } from '@tanstack/react-query'
import { NAVIGATION_QUERY_POLICY, queryClient } from '../../../lib/queryClient.ts'
import { getClassSection, getMyClasses, getSubjectClass } from '../../../services/academics/myClassesApi.ts'

/** Whose classes are read, and with which credential. Only `scope` enters a cache key. */
export interface ClassSource {
  scope: string
  institutionId: string
  token: string
}

const keys = {
  all: ['faculty', 'my-classes'] as const,
  list: (scope: string) => [...keys.all, scope, 'list'] as const,
  subject: (scope: string, offeringId: string) => [...keys.all, scope, 'class', offeringId] as const,
  section: (scope: string, sectionId: string) => [...keys.all, scope, 'section', sectionId] as const,
}

/** Refresh My Classes after teaching or a student's section changes elsewhere. */
export function invalidateMyClasses(): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: keys.all })
}

function verified<T extends { institution_id: string }>(result: T, source: ClassSource): T {
  if (result.institution_id !== source.institutionId)
    throw new Error('Your classes are unavailable for this institution.')
  return result
}

export function myClassesOptions(source: ClassSource) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: keys.list(source.scope),
    queryFn: async ({ signal }) => verified(await getMyClasses(source.token, signal), source),
  })
}

export function subjectClassOptions(source: ClassSource, offeringId: string) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: keys.subject(source.scope, offeringId),
    queryFn: async ({ signal }) => verified(await getSubjectClass(source.token, offeringId, signal), source),
  })
}

export function classSectionOptions(source: ClassSource, sectionId: string) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: keys.section(source.scope, sectionId),
    queryFn: async ({ signal }) => verified(await getClassSection(source.token, sectionId, signal), source),
  })
}
