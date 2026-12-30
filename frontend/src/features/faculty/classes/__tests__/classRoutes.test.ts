import { describe, expect, it } from 'vitest'
import {
  assessmentPath,
  classAttendancePath,
  classMarksPath,
  classSectionPath,
  markClassPath,
  markedClassPath,
  newAssessmentPath,
  resolveClassRoute,
  sectionTimetablePath,
  subjectClassPath,
} from '../classRoutes.ts'
import { OFFERING, SECTION } from './fixtures.ts'

describe('My Classes addresses', () => {
  it('opens the list, one class and one section, with or without a trailing slash', () => {
    expect(resolveClassRoute('/faculty/classes')).toEqual({ page: 'list' })
    expect(resolveClassRoute('/faculty/classes/')).toEqual({ page: 'list' })
    expect(resolveClassRoute(subjectClassPath(OFFERING))).toEqual({ page: 'class', id: OFFERING })
    expect(resolveClassRoute(`${classSectionPath(SECTION)}/`)).toEqual({ page: 'section', id: SECTION })
    const timetable = { page: 'section-timetable', id: SECTION }
    expect(resolveClassRoute(`${sectionTimetablePath(SECTION.toUpperCase())}/`)).toEqual(timetable)
  })

  it('opens the attendance of a class, a new class to mark and one already marked', () => {
    const sessionId = SECTION
    expect(resolveClassRoute(classAttendancePath(OFFERING))).toEqual({ page: 'attendance', id: OFFERING })
    expect(resolveClassRoute(`${markClassPath(OFFERING)}/`)).toEqual({ page: 'mark', id: OFFERING })
    expect(resolveClassRoute(markedClassPath(OFFERING, sessionId.toUpperCase()))).toEqual({
      page: 'marked',
      id: OFFERING,
      sessionId,
    })
  })

  it('opens the marks of a class, a new test to add and one already there', () => {
    const assessmentId = SECTION
    expect(resolveClassRoute(`${classMarksPath(OFFERING)}/`)).toEqual({ page: 'marks', id: OFFERING })
    expect(resolveClassRoute(newAssessmentPath(OFFERING))).toEqual({ page: 'new-assessment', id: OFFERING })
    expect(resolveClassRoute(assessmentPath(OFFERING, assessmentId.toUpperCase()))).toEqual({
      page: 'assessment',
      id: OFFERING,
      assessmentId,
    })
  })

  it.each([
    '/faculty/classes/unknown',
    '/faculty/classes/sections',
    '/faculty/classes/sections/unknown',
    `/faculty/classes/${OFFERING}/attendance/unknown`,
    `/faculty/classes/${OFFERING}/attendance/new/${SECTION}`,
    `/faculty/classes/${OFFERING}/attendances`,
    `/faculty/classes/${OFFERING}/marks/unknown`,
    `/faculty/classes/${OFFERING}/marks/new/${SECTION}`,
    `/faculty/classes/sections/${SECTION}/marks`,
    `/faculty/classes/${OFFERING}/timetable`,
    '/faculty/marks',
    `/faculty/classes/sections/${SECTION}/attendance`,
    `/faculty/classes/students/${OFFERING}`,
    '/faculty/profile',
  ])('does not recognise %s', (path) => {
    expect(resolveClassRoute(path)).toBeNull()
  })
})
