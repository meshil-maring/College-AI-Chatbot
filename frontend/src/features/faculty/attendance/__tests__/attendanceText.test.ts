import { describe, expect, it } from 'vitest'
import { missingMarks } from '../../shared/studentNames.ts'
import { accessNote, addDays, attendanceSubject, changeNote, notListed } from '../attendanceText.ts'
import { markedClass, register } from './fixtures.ts'

const people = (...names: string[]) => names.map((name) => ({ name }))
const HEAD = { is_teacher: false, is_head: true }

describe('attendance wording', () => {
  it('names the class it is about', () => {
    expect(attendanceSubject(register())).toBe(
      'Programming (CS101) · CSE 2026 · Section A · Semester 1 · Odd Term 2026-27',
    )
  })

  it('counts days across months, years and clock changes', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
    expect(addDays('2028-02-25', 7)).toBe('2028-03-03')
    expect(addDays('2026-03-28', 7)).toBe('2026-04-04')
  })

  it('tells a Head when a term that has not started can be marked', () => {
    const note = accessNote(register({ ...HEAD, editable_from: null, editable_until: null }))
    expect(note).toMatch(/^You can mark this class from the first day of its term, .*1.*2026\.$/)
  })

  it('tells who can still correct a class', () => {
    expect(changeNote(markedClass({ held_on: '2026-12-10' }))).toMatch(/until .*17.*2026\. After that/)
    expect(changeNote(markedClass({ held_on: '2026-12-01', can_change: false }))).toMatch(
      /^You could correct this class until .*8.*2026\. A Head of Department can still/,
    )
    expect(changeNote(markedClass(HEAD))).toBe('As Head of Department you can correct this class at any time.')
    expect(changeNote(markedClass({ is_teacher: false, can_change: false }))).toMatch(/^Only the subject teacher/)
  })

  it('names the first two students and counts the rest', () => {
    expect(missingMarks(people('Asha'))).toBe('Asha still needs a mark.')
    expect(missingMarks(people('Asha', 'Bina'))).toBe('2 students still need a mark: Asha and Bina.')
    expect(missingMarks(people('Asha', 'Bina', 'Dev', 'Esha'))).toBe(
      '4 students still need a mark: Asha, Bina and 2 more.',
    )
    expect(notListed(people('Asha', 'Bina', 'Dev'))).toMatch(/^Asha, Bina and 1 more are not listed/)
  })
})
