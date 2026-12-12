export const CLASSES_PATH = '/faculty/classes'

export type ClassRoute = { readonly page: 'list' } | { readonly page: 'class' | 'section'; readonly id: string }

export const subjectClassPath = (offeringId: string) => `${CLASSES_PATH}/${offeringId}`
export const classSectionPath = (sectionId: string) => `${CLASSES_PATH}/sections/${sectionId}`

const DETAIL_PATH = /^\/faculty\/classes(\/sections)?\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i

/** The class list, one subject class or one section; null for anything else. */
export function resolveClassRoute(pathname: string): ClassRoute | null {
  const path = pathname.replace(/\/+$/, '')
  if (path === CLASSES_PATH) return { page: 'list' }
  const match = path.match(DETAIL_PATH)
  return match ? { page: match[1] ? 'section' : 'class', id: match[2].toLowerCase() } : null
}
