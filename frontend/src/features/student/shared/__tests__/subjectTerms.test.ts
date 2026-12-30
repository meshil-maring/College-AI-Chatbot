import { describe, expect, it } from 'vitest'
import { EARLIER, subject, UPCOMING } from '../../attendance/__tests__/attendanceFixtures.ts'
import { subjectTerms } from '../subjectTerms.ts'

describe('a student’s terms', () => {
  it('groups subjects by term: the running one, earlier ones newest first, then one still to start', () => {
    const older = { ...EARLIER, semester_name: 'Semester 1', term_name: 'Odd Term', term_starts_on: '2025-08-01' }
    const terms = subjectTerms([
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
    expect(subjectTerms([])).toEqual([])
  })
})
