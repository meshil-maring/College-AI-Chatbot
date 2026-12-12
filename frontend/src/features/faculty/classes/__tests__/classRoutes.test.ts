import { describe, expect, it } from 'vitest'
import {
  classAttendancePath,
  classSectionPath,
  markClassPath,
  markedClassPath,
  resolveClassRoute,
  subjectClassPath,
} from '../classRoutes.ts'
import { OFFERING, SECTION } from './fixtures.ts'

describe('My Classes addresses', () => {
  it('opens the list, one class and one section, with or without a trailing slash', () => {
    expect(resolveClassRoute('/faculty/classes')).toEqual({ page: 'list' })
    expect(resolveClassRoute('/faculty/classes/')).toEqual({ page: 'list' })
    expect(resolveClassRoute(subjectClassPath(OFFERING))).toEqual({ page: 'class', id: OFFERING })
    expect(resolveClassRoute(`${classSectionPath(SECTION)}/`)).toEqual({ page: 'section', id: SECTION })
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

  it.each([
    '/faculty/classes/unknown',
    '/faculty/classes/sections',
    '/faculty/classes/sections/unknown',
    `/faculty/classes/${OFFERING}/attendance/unknown`,
    `/faculty/classes/${OFFERING}/attendance/new/${SECTION}`,
    `/faculty/classes/${OFFERING}/attendances`,
    `/faculty/classes/sections/${SECTION}/attendance`,
    `/faculty/classes/students/${OFFERING}`,
    '/faculty/profile',
  ])('does not recognise %s', (path) => {
    expect(resolveClassRoute(path)).toBeNull()
  })
})
