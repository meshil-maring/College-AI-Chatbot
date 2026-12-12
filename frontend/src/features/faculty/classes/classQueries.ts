import { queryOptions } from '@tanstack/react-query'
import { NAVIGATION_QUERY_POLICY, queryClient } from '../../../lib/queryClient.ts'
import { getClassSection, getMyClasses, getSubjectClass } from '../../../services/academics/myClassesApi.ts'
import { verified, type FacultySource } from '../shared/facultySource.ts'

const REFUSAL = 'Your classes are unavailable for this institution.'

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

export function myClassesOptions(source: FacultySource) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: keys.list(source.scope),
    queryFn: async ({ signal }) => verified(await getMyClasses(source.token, signal), source, REFUSAL),
  })
}

export function subjectClassOptions(source: FacultySource, offeringId: string) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: keys.subject(source.scope, offeringId),
    queryFn: async ({ signal }) => verified(await getSubjectClass(source.token, offeringId, signal), source, REFUSAL),
  })
}

export function classSectionOptions(source: FacultySource, sectionId: string) {
  return queryOptions({
    ...NAVIGATION_QUERY_POLICY,
    queryKey: keys.section(source.scope, sectionId),
    queryFn: async ({ signal }) => verified(await getClassSection(source.token, sectionId, signal), source, REFUSAL),
  })
}
