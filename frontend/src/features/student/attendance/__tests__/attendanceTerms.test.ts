import { describe, expect, it } from 'vitest'
import { attendanceTerms, termCount } from '../attendanceTerms.ts'
import { EARLIER, LOW, subject, UPCOMING } from './attendanceFixtures.ts'

describe('a student’s terms', () => {
  it('groups subjects by term: the running one, earlier ones newest first, then one still to start', () => {
    const older = { ...EARLIER, semester_name: 'Semester 1', term_name: 'Odd Term', term_starts_on: '2025-08-01' }
    const terms = attendanceTerms([
      subject('Later', UPCOMING),
      subject('Maths'),
      subject('Physics'),
      subject('Old', EARLIER),
      subject('Oldest', older),
    ])
    expect(terms.map((term) => [term.title, term.subjects.map((item) => item.subject_name)])).toEqual([
      ['Semester 3 · Odd Term 2026-27', ['Maths', 'Physics']],
      ['Semester 2 · Even Term 2025-26', ['Old']],
      ['Semester 1 · Odd Term 2025-26', ['Oldest']],
      ['Semester 4 · Even Term 2026-27', ['Later']],
    ])
    expect(attendanceTerms([])).toEqual([])
  })

  it('adds up every class of a term, those in a section left behind included', () => {
    const [term] = attendanceTerms([
      subject('Maths', LOW),
      subject('Physics'),
      subject('Maths', { academic_offering_id: 'before', is_enrolled: false, held_count: 2, attended_count: 1 }),
    ])
    expect(termCount(term)).toEqual({ held_count: 12, attended_count: 8 })
  })
})
