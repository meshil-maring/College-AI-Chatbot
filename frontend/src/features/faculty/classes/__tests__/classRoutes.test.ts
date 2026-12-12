import { describe, expect, it } from 'vitest'
import { classSectionPath, resolveClassRoute, subjectClassPath } from '../classRoutes.ts'
import { OFFERING, SECTION } from './fixtures.ts'

describe('My Classes addresses', () => {
  it('opens the list, one class and one section, with or without a trailing slash', () => {
    expect(resolveClassRoute('/faculty/classes')).toEqual({ page: 'list' })
    expect(resolveClassRoute('/faculty/classes/')).toEqual({ page: 'list' })
    expect(resolveClassRoute(subjectClassPath(OFFERING))).toEqual({ page: 'class', id: OFFERING })
    expect(resolveClassRoute(`${classSectionPath(SECTION)}/`)).toEqual({ page: 'section', id: SECTION })
  })

  it.each([
    '/faculty/classes/unknown',
    '/faculty/classes/sections',
    '/faculty/classes/sections/unknown',
    `/faculty/classes/${OFFERING}/attendance`,
    `/faculty/classes/students/${OFFERING}`,
    '/faculty/profile',
  ])('does not recognise %s', (path) => {
    expect(resolveClassRoute(path)).toBeNull()
  })
})
