import { expect, it } from 'vitest'
import { subjectTerms } from '../../shared/subjectTerms.ts'
import { termCount } from '../termCount.ts'
import { LOW, subject } from './attendanceFixtures.ts'

it('adds up every class of a term, those in a section left behind included', () => {
  const [term] = subjectTerms([
    subject('Maths', LOW),
    subject('Physics'),
    subject('Maths', { academic_offering_id: 'before', is_enrolled: false, held_count: 2, attended_count: 1 }),
  ])
  expect(termCount(term)).toEqual({ held_count: 12, attended_count: 8 })
})
