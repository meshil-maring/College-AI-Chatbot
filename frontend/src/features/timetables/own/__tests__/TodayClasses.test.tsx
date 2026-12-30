import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { OwnTimetable } from '../../../../types/timetable/ownTimetable.ts'
import type { Viewer } from '../ownWeek.ts'
import TodayClasses from '../TodayClasses.tsx'
import { noTimetable, ownClass, ownTimetable } from './fixtures.ts'

const open = (week: OwnTimetable, viewer: Viewer = 'student') => render(<TodayClasses week={week} viewer={viewer} />)
const rows = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const TODAY_AND_OTHERS = {
  2: [ownClass('Yesterday', ['p1'])],
  3: [
    ownClass('Lab', ['p1', 'p2'], { room: 'Lab 1', for_group: true }),
    ownClass('Maths', ['p3'], { teacher_names: [] }),
  ],
  4: [ownClass('Tomorrow', ['p1'])],
}

describe('today’s classes', () => {
  it('tells a student when, what, with whom and where, for today only', () => {
    open(ownTimetable(TODAY_AND_OTHERS))
    expect(rows()).toEqual([
      expect.stringMatching(/^9:00.*to 11:00.*Lab \(LAB\)Lab TeacherRoomLab 1Only for a part of your section$/),
      expect.stringMatching(/^11:30.*to 12:30.*Maths \(MAT\)Teacher not assigned yet$/),
    ])
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
  })

  it('tells a teacher which section it is, one step from marking its attendance', () => {
    open(ownTimetable(TODAY_AND_OTHERS), 'teacher')
    expect(rows()[0]).toMatch(/Lab \(LAB\)CSE 2026 · Section ARoomLab 1Part of the sectionMark attendance$/)
    const links = screen.getAllByRole('link')
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/faculty/classes/lab/attendance/new',
      '/faculty/classes/maths/attendance/new',
    ])
    expect(links[0]).toHaveAccessibleName(/^Mark attendance: Lab \(LAB\), CSE 2026 · Section A, 9:00/)
  })

  it.each<[string, OwnTimetable, Viewer, RegExp]>([
    ['a day without classes', ownTimetable({ 2: TODAY_AND_OTHERS[2] }), 'student', /^You have no classes today\.$/],
    [
      'a holiday',
      ownTimetable({}, { holidays: { 3: 'Founders’ Day' } }),
      'teacher',
      /^Today is a holiday: Founders’ Day\.$/,
    ],
    [
      'a timetable that starts later',
      noTimetable({ next_starts_on: '2027-01-04', needs_registration: true }),
      'student',
      /^The next timetable starts on .*4.*2027\.$/,
    ],
    [
      'a student who has not registered',
      noTimetable({ needs_registration: true }),
      'student',
      /^You have not finished Semester Registration\./,
    ],
    [
      'a student without a timetable',
      noTimetable(),
      'student',
      /your college publishes the timetable of your section\.$/,
    ],
    ['a teacher without a timetable', noTimetable(), 'teacher', /publishes the timetable of a section you teach\.$/],
  ])('explains %s', (_what, week, viewer, text) => {
    open(week, viewer)
    expect(screen.getByText(text)).toBeInTheDocument()
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})
