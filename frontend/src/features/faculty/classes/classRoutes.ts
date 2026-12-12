export const CLASSES_PATH = '/faculty/classes'

export type ClassRoute =
  | { readonly page: 'list' }
  | { readonly page: 'class' | 'section' | 'attendance' | 'mark'; readonly id: string }
  | { readonly page: 'marked'; readonly id: string; readonly sessionId: string }

export const subjectClassPath = (offeringId: string) => `${CLASSES_PATH}/${offeringId}`
export const classSectionPath = (sectionId: string) => `${CLASSES_PATH}/sections/${sectionId}`
/** A class's attendance, the page that marks a new class, and one class already marked. */
export const classAttendancePath = (offeringId: string) => `${subjectClassPath(offeringId)}/attendance`
export const markClassPath = (offeringId: string) => `${classAttendancePath(offeringId)}/new`
export const markedClassPath = (offeringId: string, sessionId: string) =>
  `${classAttendancePath(offeringId)}/${sessionId}`

const ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const SECTION = new RegExp(`^${CLASSES_PATH}/sections/(${ID})$`, 'i')
const CLASS = new RegExp(`^${CLASSES_PATH}/(${ID})(/attendance(?:/(new|${ID}))?)?$`, 'i')

/** The class list, a section, or a subject class and its attendance; null for anything else. */
export function resolveClassRoute(pathname: string): ClassRoute | null {
  const path = pathname.replace(/\/+$/, '')
  if (path === CLASSES_PATH) return { page: 'list' }
  const section = path.match(SECTION)
  if (section) return { page: 'section', id: section[1].toLowerCase() }
  const match = path.match(CLASS)
  if (!match) return null
  const id = match[1].toLowerCase()
  if (!match[2]) return { page: 'class', id }
  if (!match[3]) return { page: 'attendance', id }
  const last = match[3].toLowerCase()
  return last === 'new' ? { page: 'mark', id } : { page: 'marked', id, sessionId: last }
}
