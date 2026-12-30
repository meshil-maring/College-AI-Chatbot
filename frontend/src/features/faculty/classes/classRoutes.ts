export const CLASSES_PATH = '/faculty/classes'

export type ClassRoute =
  | { readonly page: 'list' }
  | {
      readonly page: 'class' | 'section' | 'section-timetable' | 'attendance' | 'mark' | 'marks' | 'new-assessment'
      readonly id: string
    }
  | { readonly page: 'marked'; readonly id: string; readonly sessionId: string }
  | { readonly page: 'assessment'; readonly id: string; readonly assessmentId: string }

export const subjectClassPath = (offeringId: string) => `${CLASSES_PATH}/${offeringId}`
export const classSectionPath = (sectionId: string) => `${CLASSES_PATH}/sections/${sectionId}`
export const sectionTimetablePath = (sectionId: string) => `${classSectionPath(sectionId)}/timetable`
/** A class's attendance, the page that marks a new class, and one class already marked. */
export const classAttendancePath = (offeringId: string) => `${subjectClassPath(offeringId)}/attendance`
export const markClassPath = (offeringId: string) => `${classAttendancePath(offeringId)}/new`
export const markedClassPath = (offeringId: string, sessionId: string) =>
  `${classAttendancePath(offeringId)}/${sessionId}`
/** A class's marks, the page that adds a test or assignment, and one of them. */
export const classMarksPath = (offeringId: string) => `${subjectClassPath(offeringId)}/marks`
export const newAssessmentPath = (offeringId: string) => `${classMarksPath(offeringId)}/new`
export const assessmentPath = (offeringId: string, assessmentId: string) =>
  `${classMarksPath(offeringId)}/${assessmentId}`

const ID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}'
const SECTION = new RegExp(`^${CLASSES_PATH}/sections/(${ID})(/timetable)?$`, 'i')
const CLASS = new RegExp(`^${CLASSES_PATH}/(${ID})(?:/(attendance|marks)(?:/(new|${ID}))?)?$`, 'i')

/** The class list, a section with its timetable, or a subject class with its attendance and marks; null for anything else. */
export function resolveClassRoute(pathname: string): ClassRoute | null {
  const path = pathname.replace(/\/+$/, '')
  if (path === CLASSES_PATH) return { page: 'list' }
  const section = path.match(SECTION)
  if (section) return { page: section[2] ? 'section-timetable' : 'section', id: section[1].toLowerCase() }
  const match = path.match(CLASS)
  if (!match) return null
  const id = match[1].toLowerCase()
  if (!match[2]) return { page: 'class', id }
  const isMarks = match[2].toLowerCase() === 'marks'
  const last = match[3]?.toLowerCase()
  if (!last) return { page: isMarks ? 'marks' : 'attendance', id }
  if (last === 'new') return { page: isMarks ? 'new-assessment' : 'mark', id }
  return isMarks ? { page: 'assessment', id, assessmentId: last } : { page: 'marked', id, sessionId: last }
}
