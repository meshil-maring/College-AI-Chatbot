import { describe, expect, it } from 'vitest'
import { FACULTY_NAV_ITEMS, FACULTY_VIEW_HEADINGS, buildFacultyNavigation } from './facultyNavigation.ts'
import { FACULTY_PATHS, resolveFacultyRoute } from './facultyRoutes.ts'

const keysFor = (permissions: readonly string[], isHead?: boolean) =>
  buildFacultyNavigation('faculty', permissions, isHead).map((item) => item.key)

describe('faculty navigation', () => {
  it('lists every view in menu order, each with a heading and its own address', () => {
    expect(FACULTY_NAV_ITEMS.map((item) => item.key)).toEqual([
      'dashboard',
      'profile',
      'classes',
      'my-timetable',
      'notices',
      'resources',
      'transfers',
      'transfer-new',
      'teaching',
      'timetables',
      'assistant',
    ])
    for (const { key } of FACULTY_NAV_ITEMS) {
      expect(FACULTY_VIEW_HEADINGS[key]).toBeTruthy()
      expect(resolveFacultyRoute(FACULTY_PATHS[key])).toEqual({ view: key })
    }
  })
  it('starts the workspace on the dashboard', () => {
    expect(resolveFacultyRoute('/faculty')).toEqual({ view: 'dashboard' })
    expect(resolveFacultyRoute('/faculty/dashboard/')).toEqual({ view: 'dashboard' })
    expect(resolveFacultyRoute('/faculty/attendance')).toBeNull()
    expect(resolveFacultyRoute('/faculty/timetables/periods')).toEqual({ view: 'timetables' })
  })
  it.each(['student', 'staff', 'admin', 'super_admin', 'unknown', null])('rejects role %s', (role) => {
    expect(buildFacultyNavigation(role)).toEqual([])
  })
  it('ignores retired teaching grants and gives each page its own grant', () => {
    expect(keysFor(['attendance.read', 'faculty.assignments.manage'])).toEqual([])
    expect(keysFor(['profile.own.read'])).toEqual(['dashboard', 'profile'])
    expect(keysFor(['students.read'])).toEqual(['classes', 'my-timetable'])
    expect(keysFor(['notices.read'])).toEqual(['notices'])
    expect(keysFor(['ai.chat'])).toEqual(['assistant'])
  })
  it('shows transfer approvals, teaching and timetables only when the server confirms a current HOD appointment', () => {
    expect(keysFor(['ai.chat'])).toEqual(['assistant'])
    expect(keysFor(['ai.chat'], true)).toEqual(['transfers', 'transfer-new', 'teaching', 'timetables', 'assistant'])
    expect(buildFacultyNavigation('student', ['ai.chat'], true)).toEqual([])
  })
  it('opens resources for resolved reader or draft grants', () => {
    expect(keysFor(['documents.read'])).toEqual(['resources'])
    expect(keysFor(['ai.knowledge.create'])).toEqual(['resources'])
  })
})
