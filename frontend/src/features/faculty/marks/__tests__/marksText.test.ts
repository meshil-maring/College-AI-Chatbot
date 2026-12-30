import { describe, expect, it } from 'vitest'
import { markText } from '../../../marks/marksLabels.ts'
import { detailsText, readDetails } from '../details/detailsText.ts'
import { isBelowPass, marksToSend, scoreRows } from '../entry/scoreEntry.ts'
import { accessNote, averageText, changeNote, marksSummary, notYetOpen, totalText } from '../marksText.ts'
import { readNumber } from '../numbers.ts'
import { assessed, assessment, published, PUBLISHED, READS_ONLY, record, studentTotal, VIEW } from './fixtures.ts'

describe('reading a mark', () => {
  it.each([
    ['17', 17],
    [' 17.5 ', 17.5],
    ['17,25', 17.25],
    ['17.', 17],
    ['0', 0],
    ['1000', 1000],
  ])('takes %j as a number', (text, number) => {
    expect(readNumber(text)).toBe(number)
  })

  it.each(['', '-1', '1.255', '17/20', '1e2', '.', 'ten', '10000'])('does not take %j', (text) => {
    expect(readNumber(text)).toBeNull()
  })

  it('tells a mark from an absence, an empty field and something that is no mark', () => {
    const rows = (text: string) => scoreRows(record(), { 'student-asha': text })[0]
    expect(rows('12.5')).toMatchObject({ entered: 12.5, isChanged: true })
    expect(rows('absent')).toMatchObject({ entered: 'absent', isChanged: true })
    expect(rows('  ')).toMatchObject({ entered: null, isChanged: false })
    expect(rows('20.5').entered).toBeUndefined()
    expect(rows('abc').entered).toBeUndefined()
  })

  it('sends only what changed, and an emptied mark as taken back', () => {
    const data = record({ students: [assessed('Asha Rao', 12), assessed('Bina Das', 9), assessed('Dev Roy', 0)] })
    const rows = scoreRows(data, { 'student-asha': '12.0', 'student-bina': '', 'student-dev': 'absent' })
    expect(marksToSend(rows)).toEqual({ 'student-bina': null, 'student-dev': 'absent' })
    expect(rows[1].note).toBe('Was 9')
  })

  it('needs a mark for everyone who had joined by that day, and keeps a published one', () => {
    const students = [
      assessed('Asha Rao', null),
      assessed('Late Lal', null, { joined_on: '2026-12-11' }),
      assessed('Gone Gill', null, { in_class: false }),
    ]
    expect(scoreRows(record({ students }), {}).map((row) => row.required)).toEqual([true, false, false])
    expect(scoreRows(record({ students }), {}).map((row) => row.note)).toEqual([
      '',
      expect.stringMatching(/^Joined .*11.*2026$/),
      'No longer in this class',
    ])
    const marked = students.map((student) => ({ ...student, mark: 5 }))
    expect(scoreRows(published({ students: marked }), {}).map((row) => row.required)).toEqual([true, false, true])
    expect(scoreRows(published({ students }), {}).map((row) => row.required)).toEqual([false, false, false])
  })

  it('points out a mark below the pass mark, but not an absence', () => {
    expect([7.99, 8, 'absent' as const, null, undefined].map((mark) => isBelowPass(mark, 8))).toEqual([
      true,
      false,
      false,
      false,
      false,
    ])
    expect(isBelowPass(0, null)).toBe(false)
  })
})

describe('the details of a test', () => {
  const text = { ...detailsText(assessment()), name: '  Test 1 ' }
  const read = (changes: Partial<typeof text>, limits = {}) =>
    readDetails({ ...text, ...changes }, { ...VIEW, ...limits })

  it('reads what is typed, and an empty pass mark as none', () => {
    const details = { name: 'Test 1', kind: 'test', held_on: '2026-12-10', maximum: 20, pass_mark: 8 }
    expect(read({})).toEqual({ details })
    expect(read({ pass_mark: ' ', maximum: '12,5' })).toEqual({
      details: { ...details, maximum: 12.5, pass_mark: null },
    })
  })

  it.each([
    [{ name: '  ' }, 'name', /Enter a name/],
    [{ held_on: '' }, 'held_on', /Choose a day from .*1.*2026 to .*12.*2026/],
    [{ held_on: '2026-07-31' }, 'held_on', /Choose a day/],
    [{ held_on: '2026-12-13' }, 'held_on', /Choose a day/],
    [{ maximum: '0' }, 'maximum', /above 0 and up to 1000/],
    [{ maximum: '1000.5' }, 'maximum', /above 0 and up to 1000/],
    [{ pass_mark: '20.5' }, 'pass_mark', /up to 20/],
    [{ pass_mark: '0' }, 'pass_mark', /above 0/],
    [{ pass_mark: 'half' }, 'pass_mark', /above 0/],
  ])('refuses %j', (changes, field, problem) => {
    expect(read(changes)).toEqual({ field, problem: expect.stringMatching(problem) })
  })

  it('keeps the day it has, and never goes below a mark already given', () => {
    expect(read({ held_on: '2026-07-20' }, { heldOn: '2026-07-20' })).toHaveProperty('details')
    expect(read({}, { highest: 20 })).toHaveProperty('details')
    expect(read({}, { highest: 20.5 })).toMatchObject({ field: 'maximum', problem: expect.stringContaining('20.5') })
  })
})

describe('what is said about marks', () => {
  it('names a mark, an average and a total', () => {
    expect([17.5, 0, 'absent' as const, null].map(markText)).toEqual(['17.5', '0', 'Absent', 'No mark'])
    expect(averageText(assessment())).toBe('—')
    expect(averageText(assessment(PUBLISHED))).toBe('17.5 of 20')
    expect(totalText(studentTotal('Asha Rao', { total: 38, total_maximum: 50 }))).toBe('38 of 50')
    expect(totalText(studentTotal('Asha Rao', { marked_count: 0, total: 0, total_maximum: 0 }))).toBe(
      'No published marks',
    )
  })

  it('counts an absence once, although it is below any pass mark', () => {
    expect(marksSummary(assessment({ missing_count: 0 }))).toBe('No marks yet')
    expect(marksSummary(assessment(PUBLISHED))).toBe('1 marked · 1 absent')
    const counts = { scored_count: 38, absent_count: 2, below_pass_count: 5, missing_count: 1 }
    expect(marksSummary(assessment(counts))).toBe('38 marked · 2 absent · 3 below the pass mark · 1 without a mark')
    expect(marksSummary(assessment({ ...counts, pass_mark: null, below_pass_count: 0, missing_count: 0 }))).toBe(
      '38 marked · 2 absent',
    )
  })

  it('says who may add and correct marks', () => {
    const head = { ...VIEW, is_head: true }
    expect(accessNote(VIEW)).toMatch(/only after you publish them\. You can correct them for 7 days/)
    expect(accessNote(head)).toMatch(/only after you publish them\. As Head of Department/)
    expect(accessNote({ ...head, is_teacher: false })).toMatch(/Only the subject teacher adds/)
    expect(accessNote({ ...VIEW, is_teacher: false })).toMatch(/^You can see these marks/)
    expect(notYetOpen(VIEW)).toBeNull()
    expect(notYetOpen({ ...VIEW, held_from: '2027-01-10' })).toMatch(/first day of the term, .*10.*2027/)
  })

  it('says who may correct one now, and until when', () => {
    expect(changeNote(record())).toMatch(/until you publish it/)
    expect(changeNote(record(READS_ONLY))).toMatch(/Only the subject teacher can change it/)
    expect(changeNote(published())).toMatch(/^You can correct these marks until .*18.*2026/)
    expect(changeNote(published({ can_change: false }))).toMatch(/^You could correct these marks until/)
    expect(changeNote(published({ is_head: true }))).toMatch(/at any time/)
    expect(changeNote(published(READS_ONLY))).toMatch(/^Only the subject teacher or a Head/)
  })
})
