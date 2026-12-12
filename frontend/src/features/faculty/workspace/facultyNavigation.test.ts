import { describe, expect, it } from 'vitest'
import {
  FACULTY_COMING_SOON_VIEWS,
  FACULTY_NAV_ITEMS,
  FACULTY_VIEW_HEADINGS,
  buildFacultyNavigation,
} from './facultyNavigation.ts'

describe('faculty navigation', () => {
  it('lists every view in menu order, each with a heading', () => {
    expect(FACULTY_NAV_ITEMS.map((item) => item.key)).toEqual([
      'profile',
      'classes',
      'notices',
      'resources',
      'transfers',
      'transfer-new',
      'teaching',
      'assistant',
    ])
    for (const item of FACULTY_NAV_ITEMS) expect(FACULTY_VIEW_HEADINGS[item.key]).toBeTruthy()
    expect(FACULTY_COMING_SOON_VIEWS).toEqual(['notices'])
  })
  it.each(['student', 'staff', 'admin', 'super_admin', 'unknown', null])('rejects role %s', (role) => {
    expect(buildFacultyNavigation(role)).toEqual([])
  })
  it('ignores retired teaching grants and respects profile/chat grants', () => {
    expect(
      buildFacultyNavigation('faculty', ['attendance.read', 'faculty.assignments.manage']).map((item) => item.key),
    ).toEqual(['notices'])
    expect(buildFacultyNavigation('faculty', ['ai.chat']).map((item) => item.key)).toEqual(['notices', 'assistant'])
  })
  it('shows My Classes to faculty who may read students', () => {
    const keys = buildFacultyNavigation('faculty', ['students.read']).map((item) => item.key)
    expect(keys).toEqual(['classes', 'notices'])
    expect(buildFacultyNavigation('faculty', ['profile.own.read']).map((item) => item.key)).not.toContain('classes')
  })
  it('shows transfer approvals and teaching only when the server confirms a current HOD appointment', () => {
    const plain = buildFacultyNavigation('faculty', ['ai.chat']).map((item) => item.key)
    expect(plain).not.toContain('transfers')
    expect(plain).not.toContain('teaching')
    expect(buildFacultyNavigation('faculty', ['ai.chat'], true).map((item) => item.key)).toEqual([
      'notices',
      'transfers',
      'transfer-new',
      'teaching',
      'assistant',
    ])
    expect(buildFacultyNavigation('student', ['ai.chat'], true)).toEqual([])
  })
  it('opens resources for resolved reader or draft grants', () => {
    expect(buildFacultyNavigation('faculty', ['documents.read']).map((item) => item.key)).toEqual([
      'notices',
      'resources',
    ])
    expect(buildFacultyNavigation('faculty', ['ai.knowledge.create']).map((item) => item.key)).toEqual([
      'notices',
      'resources',
    ])
  })
})
